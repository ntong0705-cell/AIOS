#!/usr/bin/env node

/**
 * AIOS Enhanced Daemon
 *
 * This is the enhanced version of the AIOS daemon that integrates the notification system.
 * It extends the base Courier with notification capabilities through multiple channels:
 * - FileSystemNotifier: Uses filesystem-based notifications via .notify files
 * - WebSocketNotifier: Real-time notifications via WebSocket connections
 * - HTTPCallbackNotifier: HTTP POST callbacks to registered URLs
 *
 * This daemon provides a robust mail processing system with notification capabilities.
 *
 * Usage:
 *   npx tsx scripts/aios-enhanced-daemon.ts [--bus-root=aios_bus] [--interval=1000]
 *
 * Environment Variables:
 *   AIOS_BUS_ROOT    - Root directory for the AIOS bus (default: aios_bus)
 *   AIOS_INTERVAL    - Processing interval in milliseconds (default: 1000)
 *   NVIDIA_API_KEY   - API key for NVIDIA AI integration
 */

import * as fs from 'fs';
import * as path from 'path';
import { EnhancedCourier } from '../src/services/bridge/enhanced-courier';
import { FileSystemNotifier, WebSocketNotifier, HTTPCallbackNotifier } from '../src/services/bridge/notifiers';
import { getDirectChannelServer } from '../src/services/bridge/channel/direct';
import { config } from 'dotenv';

// Load environment variables
config({ path: '.env.local' });

interface DaemonConfig {
    busRoot: string;
    intervalMs: number;
    agentConfig: Record<string, unknown>;
}

function parseArgs(): Partial<DaemonConfig> {
    const args: Partial<DaemonConfig> = {};

    for (const arg of process.argv.slice(2)) {
        if (arg.startsWith('--bus-root=')) {
            args.busRoot = arg.split('=')[1];
        } else if (arg.startsWith('--interval=')) {
            args.intervalMs = parseInt(arg.split('=')[1], 10);
        }
    }

    return args;
}

function getConfig(): DaemonConfig {
    const args = parseArgs();

    return {
        busRoot: args.busRoot || process.env.AIOS_BUS_ROOT || 'aios_bus',
        intervalMs: args.intervalMs || parseInt(process.env.AIOS_INTERVAL || '1000', 10),
        agentConfig: {
            temperature: 0.7,
            apiKey: process.env.SILICONFLOW_API_KEY || process.env.NVIDIA_API_KEY || undefined
        }
    };
}

function writeHeartbeat(busRoot: string, directChannelPort?: number): void {
    const heartbeatFile = path.join(busRoot, '.daemon.heartbeat');
    const tmpFile = heartbeatFile + '.tmp';
    const data: Record<string, unknown> = { pid: process.pid, timestamp: Date.now() };
    if (directChannelPort !== undefined) {
        data.directChannelPort = directChannelPort;
    }
    fs.writeFileSync(tmpFile, JSON.stringify(data));
    fs.renameSync(tmpFile, heartbeatFile);
}

function deleteHeartbeat(busRoot: string): void {
    const heartbeatFile = path.join(busRoot, '.daemon.heartbeat');
    try {
        if (fs.existsSync(heartbeatFile)) {
            fs.unlinkSync(heartbeatFile);
        }
    } catch {
        // Ignore errors during cleanup
    }
}

async function main(): Promise<void> {
    const config = getConfig();

    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║           AIOS Enhanced Daemon (with Notifications)          ║');
    console.log('╚══════════════════════════════════════════════════════════════╝');
    console.log(`Bus Root:    ${config.busRoot}`);
    console.log(`Interval:    ${config.intervalMs}ms`);
    console.log('');

    // Create notifiers, filtering out unsupported ones
    const notifiers = [
        new FileSystemNotifier(),
        new WebSocketNotifier(),
        new HTTPCallbackNotifier()
    ].filter(n => n.isSupported());

    console.log(`Supported notifiers: ${notifiers.map(n => n.type).join(', ') || 'none'}`);
    console.log('');

    // Create the enhanced courier
    const courier = new EnhancedCourier({
        busRoot: config.busRoot,
        agentConfig: config.agentConfig,
        notifiers
    });

    // Initialize Direct Channel server (non-fatal if it fails)
    let directChannelPort: number | undefined;
    try {
        const directChannel = getDirectChannelServer({ port: 0, debug: false });
        await directChannel.initialize();
        directChannelPort = directChannel.getPort();
        console.log(`Direct Channel: port ${directChannelPort}`);

        // Dispose on shutdown
        courier.onShutdown(async () => {
            await directChannel.dispose();
        });
    } catch (error) {
        console.warn('Direct Channel failed to start (non-fatal):', error instanceof Error ? error.message : String(error));
    }

    // Write initial heartbeat before initialization so the daemon-manager
    // can detect the daemon is starting (courier.initialize() may be slow)
    writeHeartbeat(config.busRoot, directChannelPort);

    // Initialize notifiers
    try {
        await courier.initialize();
        console.log('');
    } catch (error) {
        console.error('Failed to initialize notifiers:', error);
        process.exit(1);
    }

    // Add shutdown callback to log stats and clean up heartbeat
    let processedCount = 0;
    let errorCount = 0;

    courier.onShutdown(async () => {
        deleteHeartbeat(config.busRoot);
        console.log('');
        console.log('═══════════════════════════════════════════════════════════════');
        console.log('Daemon Statistics:');
        console.log(`  Total processed: ${processedCount}`);
        console.log(`  Errors:          ${errorCount}`);
        console.log('═══════════════════════════════════════════════════════════════');
    });

    console.log('Daemon is running. Press Ctrl+C to stop.');
    console.log('');

    // Main processing loop
    while (!courier.isShutdown()) {
        try {
            // Check if inbox has any pending mails before processing
            const inboxDir = path.join(config.busRoot, 'inbox');
            const hasPendingMails = fs.existsSync(inboxDir) &&
                fs.readdirSync(inboxDir).some(f => f.endsWith('.mail'));

            if (hasPendingMails) {
                await courier.processAllPending();
                processedCount++;
            }
        } catch (error) {
            errorCount++;
            console.error('[Daemon] Error in processing loop:', error);
        }

        // Update heartbeat every iteration
        writeHeartbeat(config.busRoot, directChannelPort);

        // Wait before next iteration
        await new Promise(resolve => setTimeout(resolve, config.intervalMs));
    }
}

// Run the daemon
main().catch(async (error) => {
    console.error('Fatal error:', error);
    // Clean up heartbeat on fatal error
    const config = getConfig();
    deleteHeartbeat(config.busRoot);
    process.exit(1);
});
