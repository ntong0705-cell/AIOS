import * as fs from 'fs';
import * as path from 'path';
import { TMLAgent } from './agent-tml';
import type { ISession } from '../protocol/core';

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
    content?: string;
    error?: string;
    status?: 'processing' | 'completed' | 'failed';
    timestamp: number;
}

export class Courier {
    private agent: TMLAgent;
    private busDir: string;
    private sessionsDir: string;
    private logsDir: string;
    
    // Session-based task queue to prevent race conditions
    private sessionQueues: Map<string, Promise<void>> = new Map();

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
        } catch (e) {}
    }

    private async processSingleMail(fileName: string) {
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

        try {
            const mailRaw = fs.readFileSync(procPath, 'utf-8');
            const mail: Mail = JSON.parse(mailRaw);
            const session = this.loadOrCreateSession(mail.sessionId);
            
            const output = await this.agent.process({ 
                message: mail.message, 
                session 
            });

            this.saveSession(mail.sessionId, output.session);

            const receipt: Receipt = {
                mailId: mail.id,
                sessionId: mail.sessionId,
                success: output.success,
                status: 'completed',
                snapshot: output.tmlState?.snapshot,
                content: output.tmlState?.content,
                error: output.error,
                timestamp: Date.now()
            };

            fs.writeFileSync(outboxPath, JSON.stringify(receipt, null, 2));
            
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
        } finally {
            if (fs.existsSync(procPath)) fs.unlinkSync(procPath);
            if (fs.existsSync(ackPath)) fs.unlinkSync(ackPath);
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