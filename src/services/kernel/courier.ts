import * as fs from 'fs';
import * as path from 'path';
import { TMLAgent } from './agent-tml';
import type { ISession } from '@/schemas/core';
import { getVFSDispatcher } from '@/services/vfs/dispatcher';

export interface Mail {
    id: string;
    sessionId: string;
    message: string;
    timestamp: number;
}

export interface Receipt {
    mailId: string;
    sessionId: string;
    success: boolean;
    snapshot?: string;
    /** @deprecated Use `data` field for structured data instead */
    content?: string;
    /** Structured data payload - preferred over content for new implementations */
    data?: any;
    error?: string;
    status?: 'processing' | 'completed' | 'failed';
    timestamp: number;
}

/** Maximum number of receipts to retain in outbox */
const MAX_RECEIPT_RETENTION = 10;

/**
 * Helper type to extract data from a receipt.
 * Returns the structured data if available.
 * Legacy content-based parsing is deprecated and removed.
 */
export function extractReceiptData<T = any>(receipt: Receipt): T | undefined {
    return receipt.data as T;
}

/**
 * Hooks for extending Courier behavior at key processing points.
 * Allows external systems to react to mail lifecycle events.
 */
export interface CourierHooks {
    /**
     * Called when mail processing starts.
     * @param mailId - The ID of the mail being processed
     * @param sessionId - The session ID associated with the mail
     */
    onProcessingStart?: (mailId: string, sessionId: string) => Promise<void>;

    /**
     * Called when a receipt is ready (success or failure).
     * @param mailId - The ID of the mail that was processed
     * @param receipt - The receipt containing processing results
     */
    onReceiptReady?: (mailId: string, receipt: Receipt) => Promise<void>;

    /**
     * Called when an error occurs during processing.
     * @param mailId - The ID of the mail that failed
     * @param error - The error that occurred
     */
    onError?: (mailId: string, error: Error) => Promise<void>;
}

export class Courier {
    private agent: TMLAgent;
    private busDir: string;
    private sessionsDir: string;
    private logsDir: string;

    // Session-based task queue to prevent race conditions
    private sessionQueues: Map<string, Promise<void>> = new Map();

    // Registered hooks for extensibility
    private hooks: CourierHooks = {};

    constructor(busRoot: string = 'aios_bus', config: any = {}) {
        this.busDir = busRoot;
        this.sessionsDir = path.join(busRoot, 'sessions');
        this.logsDir = path.join(busRoot, 'logs');
        this.agent = new TMLAgent(config);
        
        this.ensureDir(path.join(busRoot, 'inbox'));
        this.ensureDir(path.join(busRoot, 'processing'));
        this.ensureDir(path.join(busRoot, 'outbox'));
        this.ensureDir(this.sessionsDir);
        this.ensureDir(this.logsDir);

        // Startup Recovery: Move stuck files back to inbox
        this.recoverProcessing();
    }

    /**
     * Register hooks to extend Courier behavior.
     * Hooks allow external systems to react to mail lifecycle events.
     * @param hooks - The hooks to register
     */
    registerHook(hooks: CourierHooks): void {
        this.hooks = {
            ...this.hooks,
            ...hooks
        };
    }

    /**
     * Get currently registered hooks.
     * @returns The registered hooks
     */
    getHooks(): CourierHooks {
        return { ...this.hooks };
    }

    /**
     * Clear all registered hooks.
     */
    clearHooks(): void {
        this.hooks = {};
    }

    private ensureDir(dir: string) {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    }

    /**
     * Recover files left in 'processing' directory from previous crash
     * or those that have timed out.
     */
    public recoverProcessing(timeoutMs: number = 60000) {
        const procDir = path.join(this.busDir, 'processing');
        const inboxDir = path.join(this.busDir, 'inbox');
        
        if (!fs.existsSync(procDir)) return;

        const files = fs.readdirSync(procDir).filter(f => f.endsWith('.mail'));
        const now = Date.now();

        for (const file of files) {
            const filePath = path.join(procDir, file);
            try {
                const stats = fs.statSync(filePath);
                const age = now - stats.mtimeMs;

                if (age > timeoutMs) {
                    console.log(`[Courier] Recovering stuck/timed-out mail: ${file} (Age: ${Math.round(age/1000)}s)`);
                    fs.renameSync(filePath, path.join(inboxDir, file));
                    
                    // Also remove stale .ack files if they exist
                    const ackPath = path.join(this.busDir, 'outbox', file.replace('.mail', '.ack'));
                    if (fs.existsSync(ackPath)) fs.unlinkSync(ackPath);
                }
            } catch (e) {
                console.error(`[Courier] Failed to recover ${file}:`, e);
            }
        }
    }

    async processAllPending() {
        // Run a periodic recovery check
        this.recoverProcessing();

        const inbox = path.join(this.busDir, 'inbox');
        const files = fs.readdirSync(inbox).filter(f => f.endsWith('.mail'));

        // Anti-hallucination lock: skip processing if inbox is empty
        if (files.length === 0) {
            return;
        }

        // Map files to promises but enforce session serialization
        await Promise.all(files.map(f => this.scheduleMail(f)));
    }

    /**
     * Schedule a mail for processing, ensuring serialization per session
     */
    private async scheduleMail(fileName: string) {
        const inboxPath = path.join(this.busDir, 'inbox', fileName);
        
        // 1. Peek at the file to get sessionId (without moving it yet)
        let sessionId = 'unknown';
        try {
            const content = fs.readFileSync(inboxPath, 'utf-8');
            const mail = JSON.parse(content);
            sessionId = mail.sessionId || 'unknown';
        } catch (e) {
            // Corrupt file, move to logs/failed
            this.archiveCorrupt(fileName);
            return;
        }

        // 2. Add to session queue
        const previousTask = this.sessionQueues.get(sessionId) || Promise.resolve();
        
        const currentTask = previousTask.then(async () => {
            await this.processSingleMail(fileName);
        }).catch(err => {
            console.error(`[Courier] Queue error for session ${sessionId}:`, err);
        });

        this.sessionQueues.set(sessionId, currentTask);
        return currentTask;
    }

    private archiveCorrupt(fileName: string) {
        const inboxPath = path.join(this.busDir, 'inbox', fileName);
        const failPath = path.join(this.logsDir, `corrupt_${Date.now()}_${fileName}`);
        try {
            fs.renameSync(inboxPath, failPath);
            console.error(`[Courier] Archived corrupt mail: ${fileName}`);
        } catch (e) {
            console.error(`[Courier] Failed to archive corrupt mail ${fileName}:`, e);
        }
    }

    protected async processSingleMail(fileName: string) {
        const inboxPath = path.join(this.busDir, 'inbox', fileName);
        const procPath = path.join(this.busDir, 'processing', fileName);
        const ackPath = path.join(this.busDir, 'outbox', fileName.replace('.mail', '.ack'));
        const outboxPath = path.join(this.busDir, 'outbox', fileName.replace('.mail', '.receipt'));

        try {
            // Atomic lock via rename
            fs.renameSync(inboxPath, procPath);
            
            // Write ACK
            fs.writeFileSync(ackPath, JSON.stringify({
                status: 'processing',
                timestamp: Date.now()
            }));
        } catch (e) {
            return; // Already picked up or error
        }

        let mailId = fileName.replace('.mail', '');
        let sessionId = 'unknown';

        try {
            const mailRaw = fs.readFileSync(procPath, 'utf-8');
            const mail: Mail = JSON.parse(mailRaw);
            mailId = mail.id;
            sessionId = mail.sessionId;

            await this.callHook('onProcessingStart', mailId, sessionId);

            const session = this.loadOrCreateSession(mail.sessionId);

            const output = await this.agent.process({
                message: mail.message,
                session
            });

            this.saveSession(mail.sessionId, output.session);

            let content = output.tmlState?.content;
            let snapshot = output.tmlState?.snapshot;

            // Execute system actions if present
            for (const action of output.actions) {
                if (action.type === 'EXEC_SYS') {
                    const dispatcher = getVFSDispatcher();
                    let targetPath = action.payload.command;
                    let operation: 'read' | 'write' | 'exec' = 'read';
                    let execCmd: string | undefined;
                    let execArgs: unknown[] = [];

                    // Handle different command formats
                    if (targetPath.startsWith('cat ')) {
                        targetPath = targetPath.slice(4).trim();
                        operation = 'read';
                    } else if (action.payload.args && action.payload.args.length > 0) {
                        // If args are provided separately, it's likely an EXEC
                        operation = 'exec';
                        execCmd = targetPath.split('/').pop();
                        // If it's something like /sys/debug/dry_run, the path is /sys/debug
                        targetPath = targetPath.split('/').slice(0, -1).join('/');
                        execArgs = action.payload.args;
                    } else if (targetPath.includes('/sys/debug/')) {
                        // Default to read for debug nodes unless specified
                        operation = 'read';
                    }

                    const result = await dispatcher.execute({
                        path: targetPath,
                        operation: operation,
                        session: output.session,
                        data: operation === 'exec' ? { cmd: execCmd, args: execArgs } : undefined
                    });

                    if (result.success) {
                        // New format: Return structured data directly
                        const { renderTML } = await import('../tml/pipeline');
                        const jsonResult = JSON.stringify(result.data, null, 2);
                        // Keep content for backward compatibility, but also set data
                        content = `<Box border="single" title="SYS_RESULT">\n\`\`\`json\n${jsonResult}\n\`\`\`\n</Box>`;
                        snapshot = renderTML(content).snapshot;

                        const receipt = this.buildReceipt(mail, output.success, snapshot, content, result.data, output.error);
                        fs.writeFileSync(outboxPath, JSON.stringify(receipt, null, 2));
                        await this.callHook('onReceiptReady', mailId, receipt);

                        // Archive original mail
                        const logPath = path.join(this.logsDir, `${Date.now()}_${fileName}`);
                        fs.writeFileSync(logPath, mailRaw);
                        return; // Skip the default receipt creation below
                    } else {
                        content = `<Box border="single" color="red" title="SYS_ERROR">\n${result.error}\n</Box>`;
                        const { renderTML } = await import('../tml/pipeline');
                        snapshot = renderTML(content).snapshot;
                    }
                    break;
                }
            }

            const receipt = this.buildReceipt(mail, output.success, snapshot, content, undefined, output.error);
            fs.writeFileSync(outboxPath, JSON.stringify(receipt, null, 2));
            await this.callHook('onReceiptReady', mailId, receipt);

            // Archive original mail
            const logPath = path.join(this.logsDir, `${Date.now()}_${fileName}`);
            fs.writeFileSync(logPath, mailRaw);

        } catch (e: any) {
            console.error(`[Courier] Error processing ${fileName}:`, e);
            const errorMail = { id: fileName.replace('.mail', ''), sessionId: 'unknown', message: '', timestamp: Date.now() };
            const errorReceipt = this.buildReceipt(errorMail, false, undefined, undefined, undefined, e.message);
            fs.writeFileSync(outboxPath, JSON.stringify(errorReceipt, null, 2));

            await this.callHook('onError', mailId, e instanceof Error ? e : new Error(String(e)));
            await this.callHook('onReceiptReady', mailId, errorReceipt);
        } finally {
            if (fs.existsSync(procPath)) fs.unlinkSync(procPath);
            // Note: We intentionally do NOT delete the .ack file here
            // Receipt retention is handled by cleanupOldReceipts()
            this.cleanupOldReceipts();
        }
    }

    /**
     * Clean up old receipts to enforce retention limit.
     */
    private cleanupOldReceipts(): void {
        const outboxDir = path.join(this.busDir, 'outbox');
        if (!fs.existsSync(outboxDir)) return;

        try {
            const files = fs.readdirSync(outboxDir)
                .filter(f => f.endsWith('.receipt') || f.endsWith('.ack'))
                .map(f => ({
                    name: f,
                    path: path.join(outboxDir, f),
                    mtime: fs.statSync(path.join(outboxDir, f)).mtimeMs
                }))
                .sort((a, b) => b.mtime - a.mtime);

            for (const file of files.slice(MAX_RECEIPT_RETENTION)) {
                try { fs.unlinkSync(file.path); } catch {}
            }
        } catch (e) {
            console.error('[Courier] Error during receipt cleanup:', e);
        }
    }

    private loadOrCreateSession(sessionId: string): ISession {
        const sessionPath = path.join(this.sessionsDir, `${sessionId}.json`);
        if (fs.existsSync(sessionPath)) {
            try {
                return JSON.parse(fs.readFileSync(sessionPath, 'utf-8'));
            } catch (e) {
                console.error(`[Courier] Corrupt session ${sessionId}, creating new.`);
            }
        }
        const session = this.agent.createSession({ debug: true });
        session.id = sessionId;
        return session;
    }

    private saveSession(sessionId: string, session: ISession) {
        const sessionPath = path.join(this.sessionsDir, `${sessionId}.json`);
        fs.writeFileSync(sessionPath, JSON.stringify(session, null, 2));
    }

    private buildReceipt(
        mail: Mail,
        success: boolean,
        snapshot?: string,
        content?: string,
        data?: unknown,
        error?: string
    ): Receipt {
        return {
            mailId: mail.id,
            sessionId: mail.sessionId,
            success,
            status: success ? 'completed' : 'failed',
            snapshot,
            content,
            data,
            error,
            timestamp: Date.now()
        };
    }

    private async callHook<T extends keyof CourierHooks>(
        hookName: T,
        ...args: Parameters<NonNullable<CourierHooks[T]>>
    ): Promise<void> {
        const hook = this.hooks[hookName];
        if (!hook) return;

        try {
            await (hook as (...args: unknown[]) => Promise<void>)(...args);
        } catch (error) {
            console.error(`[Courier] ${hookName} hook failed:`, error);
        }
    }
}