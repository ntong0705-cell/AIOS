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
    timestamp: number;
}

export class Courier {
    private agent: TMLAgent;
    private busDir: string;
    private sessionsDir: string;
    
    // Session-based task queue to prevent race conditions
    private sessionQueues: Map<string, Promise<void>> = new Map();

    constructor(busRoot: string = 'aios_bus', config: any = {}) {
        this.busDir = busRoot;
        this.sessionsDir = path.join(busRoot, 'sessions');
        this.agent = new TMLAgent(config);
        
        this.ensureDir(path.join(busRoot, 'inbox'));
        this.ensureDir(path.join(busRoot, 'processing'));
        this.ensureDir(path.join(busRoot, 'outbox'));
        this.ensureDir(this.sessionsDir);

        // Startup Recovery: Move stuck files back to inbox
        this.recoverProcessing();
    }

    private ensureDir(dir: string) {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    }

    /**
     * Recover files left in 'processing' directory from previous crash
     */
    private recoverProcessing() {
        const procDir = path.join(this.busDir, 'processing');
        const inboxDir = path.join(this.busDir, 'inbox');
        
        if (!fs.existsSync(procDir)) return;

        const stuckFiles = fs.readdirSync(procDir).filter(f => f.endsWith('.mail'));
        for (const file of stuckFiles) {
            try {
                console.log(`[Courier] Recovering stuck mail: ${file}`);
                fs.renameSync(path.join(procDir, file), path.join(inboxDir, file));
            } catch (e) {
                console.error(`[Courier] Failed to recover ${file}:`, e);
            }
        }
    }

    async processAllPending() {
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
            // If we can't read/parse, we can't queue properly. 
            // Move to processing and fail it immediately in the actual processor.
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

    private async processSingleMail(fileName: string) {
        const inboxPath = path.join(this.busDir, 'inbox', fileName);
        const procPath = path.join(this.busDir, 'processing', fileName);
        const outboxPath = path.join(this.busDir, 'outbox', fileName.replace('.mail', '.receipt'));

        try {
            // Atomic lock via rename
            fs.renameSync(inboxPath, procPath);
        } catch (e) {
            return; // Already picked up by another worker or race condition
        }

        try {
            const mail: Mail = JSON.parse(fs.readFileSync(procPath, 'utf-8'));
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
                snapshot: output.tmlState?.snapshot,
                content: output.tmlState?.content,
                error: output.error,
                timestamp: Date.now()
            };

            fs.writeFileSync(outboxPath, JSON.stringify(receipt, null, 2));
        } catch (e: any) {
            console.error(`[Courier] Error processing ${fileName}:`, e);
            // Write failure receipt
            const errorReceipt = {
                mailId: fileName.replace('.mail', ''),
                sessionId: 'unknown',
                success: false,
                error: e.message,
                timestamp: Date.now()
            };
            fs.writeFileSync(outboxPath, JSON.stringify(errorReceipt, null, 2));
        } finally {
            if (fs.existsSync(procPath)) fs.unlinkSync(procPath);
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