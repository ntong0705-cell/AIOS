#!/usr/bin/env node

import { Command } from 'commander';
import { AIOSAgentSDK } from './aios-agent-sdk';
import type { Receipt } from '@/services/kernel/courier';

interface CLIOptions {
    session?: string;
    wait?: boolean;
    timeout?: string;
    stream?: boolean;
    json?: boolean;
    history?: boolean;
    busRoot?: string;
    debug?: boolean;
}

const program = new Command();

program
    .name('aios-cli')
    .description('AIOS Agent Bridge CLI - Send messages to AIOS and manage sessions')
    .version('1.0.0')
    .option('--bus-root <path>', 'AIOS bus root directory', 'aios_bus')
    .option('--debug', 'Enable debug logging', false);

/**
 * Format output as JSON or plain text
 */
function output(data: unknown, options: { json?: boolean } = {}): void {
    if (options.json) {
        console.log(JSON.stringify(data, null, 2));
    } else {
        console.log(data);
    }
}

/**
 * Format receipt for display
 */
function formatReceipt(receipt: Receipt): string {
    const lines = [
        `Mail ID: ${receipt.mailId}`,
        `Session ID: ${receipt.sessionId}`,
        `Status: ${receipt.status}`,
        `Success: ${receipt.success}`,
        `Timestamp: ${new Date(receipt.timestamp).toISOString()}`
    ];

    if (receipt.error) {
        lines.push(`Error: ${receipt.error}`);
    }

    if (receipt.content) {
        lines.push(`Content: ${receipt.content.slice(0, 200)}${receipt.content.length > 200 ? '...' : ''}`);
    }

    if (receipt.snapshot) {
        lines.push(`Snapshot: ${receipt.snapshot.slice(0, 200)}${receipt.snapshot.length > 200 ? '...' : ''}`);
    }

    return lines.join('\n');
}

/**
 * Create SDK instance with options
 */
function createSDK(options: CLIOptions): AIOSAgentSDK {
    return new AIOSAgentSDK({
        busRoot: options.busRoot,
        debug: options.debug
    });
}

/**
 * Parse timeout option
 */
function parseTimeout(timeoutStr: string | undefined, defaultValue: number): number {
    if (!timeoutStr) return defaultValue;
    const parsed = parseInt(timeoutStr, 10);
    return isNaN(parsed) ? defaultValue : parsed;
}

// Command: send
program
    .command('send')
    .description('Send a message to AIOS')
    .argument('<message>', 'Message to send')
    .option('-s, --session <id>', 'Session ID (auto-generated if not provided)')
    .option('-w, --wait', 'Wait for processing to complete', false)
    .option('-t, --timeout <ms>', 'Timeout in milliseconds', '60000')
    .option('--stream', 'Stream progress updates', false)
    .option('-j, --json', 'Output as JSON', false)
    .action(async (message: string, options: CLIOptions) => {
        const sdk = createSDK(options);
        const timeout = parseTimeout(options.timeout, 60000);

        try {
            const result = await sdk.send(message, {
                sessionId: options.session,
                waitForCompletion: options.wait,
                timeout,
                onProgress: options.stream ? (status) => {
                    console.error(`[${status}]`);
                } : undefined
            });

            if (options.json) {
                output({
                    mailId: result.mailId,
                    sessionId: result.sessionId,
                    status: result.status,
                    timestamp: result.timestamp,
                    receipt: result.receipt
                }, { json: true });
            } else {
                if (options.stream && result.receipt) {
                    console.log(formatReceipt(result.receipt));
                } else {
                    console.log(`Mail ID: ${result.mailId}`);
                    console.log(`Session ID: ${result.sessionId}`);
                    console.log(`Status: ${result.status}`);

                    if (result.receipt) {
                        console.log('\n--- Receipt ---');
                        console.log(formatReceipt(result.receipt));
                    }
                }
            }

            // Exit with error code if processing failed
            if (result.status === 'failed') {
                process.exit(1);
            }

            process.exit(0);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);

            if (options.json) {
                output({ error: errorMessage }, { json: true });
            } else {
                console.error(`Error: ${errorMessage}`);
            }

            // Exit code 2 for timeout, 1 for other errors
            if (errorMessage.includes('Timeout')) {
                process.exit(2);
            }
            process.exit(1);
        } finally {
            sdk.dispose();
        }
    });

// Command: wait
program
    .command('wait')
    .description('Wait for a mail to complete processing')
    .argument('<mailId>', 'Mail ID to wait for')
    .option('-t, --timeout <ms>', 'Timeout in milliseconds', '60000')
    .option('-j, --json', 'Output as JSON', false)
    .action(async (mailId: string, options: CLIOptions) => {
        const sdk = createSDK(options);
        const timeout = parseTimeout(options.timeout, 60000);

        try {
            const receipt = await sdk.waitForReceipt(mailId, timeout);

            if (options.json) {
                output(receipt, { json: true });
            } else {
                console.log(formatReceipt(receipt));
            }

            if (!receipt.success) {
                process.exit(1);
            }

            process.exit(0);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);

            if (options.json) {
                output({ error: errorMessage }, { json: true });
            } else {
                console.error(`Error: ${errorMessage}`);
            }

            if (errorMessage.includes('Timeout')) {
                process.exit(2);
            }
            process.exit(1);
        } finally {
            sdk.dispose();
        }
    });

// Command: session
program
    .command('session')
    .description('Get session information')
    .argument('<sessionId>', 'Session ID to query')
    .option('-h, --history', 'Show session history (if available)', false)
    .option('-j, --json', 'Output as JSON', false)
    .action(async (sessionId: string, options: CLIOptions) => {
        const sdk = createSDK(options);

        try {
            const session = await sdk.getSession(sessionId);

            if (!session) {
                if (options.json) {
                    output({ error: `Session not found: ${sessionId}` }, { json: true });
                } else {
                    console.error(`Session not found: ${sessionId}`);
                }
                process.exit(1);
            }

            if (options.json) {
                output(session, { json: true });
            } else {
                console.log(`Session ID: ${session.id}`);
                console.log(`Mode: ${JSON.stringify(session.mode)}`);
                console.log(`Turn Count: ${session.turnCount}`);
                console.log(`Metabolism:`, session.metabolism);

                if (options.history && session.history) {
                    console.log('\n--- History ---');
                    console.log(JSON.stringify(session.history, null, 2));
                }
            }

            process.exit(0);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);

            if (options.json) {
                output({ error: errorMessage }, { json: true });
            } else {
                console.error(`Error: ${errorMessage}`);
            }

            process.exit(1);
        } finally {
            sdk.dispose();
        }
    });

// Command: stream
program
    .command('stream')
    .description('Stream session updates in real-time')
    .argument('<sessionId>', 'Session ID to stream')
    .option('-j, --json', 'Output as JSON', false)
    .action(async (sessionId: string, options: CLIOptions) => {
        const sdk = createSDK(options);

        try {
            if (!options.json) {
                console.error(`Streaming session: ${sessionId}`);
                console.error('Press Ctrl+C to stop\n');
            }

            for await (const receipt of sdk.streamSession(sessionId)) {
                if (options.json) {
                    output(receipt, { json: true });
                } else {
                    console.log(formatReceipt(receipt));
                    console.log('---');
                }
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);

            if (options.json) {
                output({ error: errorMessage }, { json: true });
            } else {
                console.error(`Error: ${errorMessage}`);
            }

            process.exit(1);
        } finally {
            sdk.dispose();
        }
    });

// Helper for debug commands
async function handleDebugAction(
    options: CLIOptions, 
    action: (sdk: AIOSAgentSDK) => Promise<unknown>
) {
    const sdk = createSDK(options);
    try {
        const result = await action(sdk);
        output(result, { json: options.json });
        process.exit(0);
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        if (options.json) {
            output({ error: errorMessage }, { json: true });
        } else {
            console.error(`Debug Error: ${errorMessage}`);
        }
        process.exit(1);
    } finally {
        sdk.dispose();
    }
}

// Command Group: debug
const debug = program.command('debug').description('ANDT Debugging tools (Agent F12)');

debug
    .command('audit')
    .description('Get context audit (cognitive load) for a session')
    .argument('<sessionId>', 'Session ID to inspect')
    .option('-j, --json', 'Output as JSON', false)
    .action((sessionId, options) => handleDebugAction(options, sdk => sdk.devtools.inspect(sessionId).getPerformance()));

debug
    .command('trace')
    .description('Get neural trace (causality) for a session')
    .argument('<sessionId>', 'Session ID to inspect')
    .option('-j, --json', 'Output as JSON', false)
    .action((sessionId, options) => handleDebugAction(options, sdk => sdk.devtools.inspect(sessionId).getConsole()));

debug
    .command('roi')
    .description('Get metabolic ROI (efficiency) for a session')
    .argument('<sessionId>', 'Session ID to inspect')
    .option('-j, --json', 'Output as JSON', false)
    .action((sessionId, options) => handleDebugAction(options, sdk => sdk.devtools.inspect(sessionId).getMetabolicROI()));

debug
    .command('dry-run')
    .description('Simulate TML rendering')
    .argument('<tml>', 'TML code to simulate')
    .option('-j, --json', 'Output as JSON', false)
    .action((tml, options) => handleDebugAction(options, sdk => sdk.devtools.simulate(tml)));

export { program };
export default program;
