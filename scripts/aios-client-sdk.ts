
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

export interface Mail {
    id: string;
    sessionId: string;
    message: string;
}

export interface Receipt {
    mailId: string;
    sessionId: string;
    success: boolean;
    status: 'completed' | 'failed';
    snapshot?: string;
    content?: string;
    error?: string;
    timestamp: number;
}

export class AIOSClient {
    private busDir: string;

    constructor(busDir: string = 'aios_bus') {
        this.busDir = busDir;
    }

    /**
     * Send a message and wait for the receipt.
     * Includes polling for ACK and then the final Receipt.
     */
    async sendAndWait(sessionId: string, message: string, timeoutMs: number = 60000): Promise<Receipt> {
        const id = uuidv4();
        const mail: Mail = { id, sessionId, message };
        const fileName = `${id}.mail`;
        const inboxPath = path.join(this.busDir, 'inbox', fileName);
        const ackPath = path.join(this.busDir, 'outbox', `${id}.ack`);
        const receiptPath = path.join(this.busDir, 'outbox', `${id}.receipt`);

        // 1. Send mail
        fs.writeFileSync(inboxPath, JSON.stringify(mail, null, 2));
        console.log(`[Client] Mail sent: ${id}`);

        const start = Date.now();

        // 2. Poll for ACK or Receipt
        while (Date.now() - start < timeoutMs) {
            // Check for Receipt (Success/Failure)
            if (fs.existsSync(receiptPath)) {
                const receipt: Receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf-8'));
                // Cleanup
                fs.unlinkSync(receiptPath);
                return receipt;
            }

            // Check for ACK (Status update)
            if (fs.existsSync(ackPath)) {
                // Task is being processed, maybe extend timeout or just wait
                // console.log(`[Client] Task ${id} is being processed...`);
            }

            await new Promise(resolve => setTimeout(resolve, 500));
        }

        throw new Error(`Timeout waiting for AIOS receipt after ${timeoutMs}ms`);
    }
}
