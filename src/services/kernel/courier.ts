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

            // Call onProcessingStart hook
            if (this.hooks.onProcessingStart) {
                try {
                    await this.hooks.onProcessingStart(mailId, sessionId);
                } catch (hookError) {
                    console.error(`[Courier] onProcessingStart hook failed for ${mailId}:`, hookError);
                }
            }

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

                        // Create receipt with both data (new) and content (legacy)
                        const receipt: Receipt = {
                            mailId: mail.id,
                            sessionId: mail.sessionId,
                            success: output.success,
                            status: 'completed',
                            snapshot: snapshot,
                            data: result.data, // Structured data (new format)
                            content: content,  // Legacy format for backward compatibility
                            error: output.error,
                            timestamp: Date.now()
                        };

                        fs.writeFileSync(outboxPath, JSON.stringify(receipt, null, 2));

                        // Call onReceiptReady hook
                        if (this.hooks.onReceiptReady) {
                            try {
                                await this.hooks.onReceiptReady(mailId, receipt);
                            } catch (hookError) {
                                console.error(`[Courier] onReceiptReady hook failed for ${mailId}:`, hookError);
                            }
                        }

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

            const receipt: Receipt = {
                mailId: mail.id,
                sessionId: mail.sessionId,
                success: output.success,
                status: 'completed',
                snapshot: snapshot,
                content: content,
                error: output.error,
                timestamp: Date.now()
            };

            fs.writeFileSync(outboxPath, JSON.stringify(receipt, null, 2));

            // Call onReceiptReady hook
            if (this.hooks.onReceiptReady) {
                try {
                    await this.hooks.onReceiptReady(mailId, receipt);
                } catch (hookError) {
                    console.error(`[Courier] onReceiptReady hook failed for ${mailId}:`, hookError);
                }
            }

            // Archive original mail
            const logPath = path.join(this.logsDir, `${Date.now()}_${fileName}`);
            fs.writeFileSync(logPath, mailRaw);

        } catch (e: any) {
            console.error(`[Courier] Error processing ${fileName}:`, e);
            const errorReceipt: Receipt = {
                mailId: fileName.replace('.mail', ''),
                sessionId: 'unknown',
                success: false,
                status: 'failed',
                error: e.message,
                timestamp: Date.now()
            };
            fs.writeFileSync(outboxPath, JSON.stringify(errorReceipt, null, 2));

            // Call onError hook
            if (this.hooks.onError) {
                try {
                    await this.hooks.onError(mailId, e instanceof Error ? e : new Error(String(e)));
                } catch (hookError) {
                    console.error(`[Courier] onError hook failed for ${mailId}:`, hookError);
                }
            }

            // Call onReceiptReady hook even for errors (with error receipt)
            if (this.hooks.onReceiptReady) {
                try {
                    await this.hooks.onReceiptReady(mailId, errorReceipt);
                } catch (hookError) {
                    console.error(`[Courier] onReceiptReady hook failed for ${mailId}:`, hookError);
                }
            }
        } finally {
            if (fs.existsSync(procPath)) fs.unlinkSync(procPath);
            // Note: We intentionally do NOT delete the .ack file here
            // Receipt retention is handled by cleanupOldReceipts()
            this.cleanupOldReceipts();
        }
    }

    /**
     * Generate a system heartbeat receipt for idle state.
     * Returns a minimal TML receipt indicating system is alive.
     */
    public generateHeartbeatReceipt(): Receipt {
        const timestamp = Date.now();
        const mailId = `heartbeat_${timestamp}`;
        const heartbeatTML = '<Box border="single"><Text>AIOS Heartbeat</Text></Box>';

        return {
            mailId,
            sessionId: 'system',
            success: true,
            status: 'completed',
            content: heartbeatTML,
            data: { type: 'heartbeat', timestamp },
            timestamp
        };
    }

    /**
     * Generate heartbeat if system is idle (no pending mails).
     * Called by daemon when no mails to process.
     * @returns Heartbeat receipt if idle, null otherwise
     */
    public generateHeartbeatIfIdle(): Receipt | null {
        const inboxDir = path.join(this.busDir, 'inbox');

        // Check if inbox is empty
        if (!fs.existsSync(inboxDir)) {
            return this.generateHeartbeatReceipt();
        }

        const pendingMails = fs.readdirSync(inboxDir).filter(f => f.endsWith('.mail'));
        if (pendingMails.length === 0) {
            return this.generateHeartbeatReceipt();
        }

        return null;
    }

    /**
     * Clean up old receipts to enforce retention limit.
     * Keeps only the most recent MAX_RECEIPT_RETENTION receipts.
     */
    private cleanupOldReceipts(): void {
        const outboxDir = path.join(this.busDir, 'outbox');
        if (!fs.existsSync(outboxDir)) return;

        try {
            // Get all receipt and ack files with their stats
            const files = fs.readdirSync(outboxDir)
                .filter(f => f.endsWith('.receipt') || f.endsWith('.ack'))
                .map(f => {
                    const filePath = path.join(outboxDir, f);
                    try {
                        const stats = fs.statSync(filePath);
                        return { name: f, path: filePath, mtime: stats.mtimeMs };
                    } catch {
                        return null;
                    }
                })
                .filter((f): f is { name: string; path: string; mtime: number } => f !== null)
                .sort((a, b) => b.mtime - a.mtime); // Sort newest first

            // Delete files beyond the retention limit
            if (files.length > MAX_RECEIPT_RETENTION) {
                const filesToDelete = files.slice(MAX_RECEIPT_RETENTION);
                for (const file of filesToDelete) {
                    try {
                        fs.unlinkSync(file.path);
                    } catch (e) {
                        console.error(`[Courier] Failed to delete old receipt ${file.name}:`, e);
                    }
                }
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
}