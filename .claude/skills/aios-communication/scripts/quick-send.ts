#!/usr/bin/env tsx
/**
 * AIOS Quick Send Script
 *
 * Quickly send a message to AIOS and display the result.
 * Usage: npx tsx scripts/quick-send.ts "Your message here" [--session <id>]
 */

import { AIOSAgentSDK } from '../../../../src/aios/agent-bridge/sdk';

interface QuickSendOptions {
  message: string;
  sessionId?: string;
  timeout?: number;
  debug?: boolean;
}

function parseArgs(): QuickSendOptions {
  const args = process.argv.slice(2);
  const options: QuickSendOptions = {
    message: '',
    timeout: 60000,
    debug: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--session' || arg === '-s') {
      options.sessionId = args[++i];
    } else if (arg === '--timeout' || arg === '-t') {
      options.timeout = parseInt(args[++i], 10);
    } else if (arg === '--debug' || arg === '-d') {
      options.debug = true;
    } else if (!arg.startsWith('-') && !options.message) {
      options.message = arg;
    }
  }

  // If message contains spaces, it might have been split
  if (!options.message && args.length > 0) {
    const nonFlagArgs = args.filter(a => !a.startsWith('-'));
    if (nonFlagArgs.length > 0) {
      options.message = nonFlagArgs.join(' ');
    }
  }

  return options;
}

function printBox(text: string, width: number = 60): void {
  const lines = text.split('\n');
  const top = '┌' + '─'.repeat(width - 2) + '┐';
  const bottom = '└' + '─'.repeat(width - 2) + '┘';

  console.log(top);
  for (const line of lines) {
    const truncated = line.slice(0, width - 4);
    const padded = truncated.padEnd(width - 4, ' ');
    console.log('│ ' + padded + ' │');
  }
  console.log(bottom);
}

function printDivider(): void {
  console.log('─'.repeat(60));
}

async function main() {
  const options = parseArgs();

  if (!options.message) {
    console.log('AIOS Quick Send - Send a message to AIOS\n');
    console.log('Usage:');
    console.log('  npx tsx scripts/quick-send.ts "Your message" [options]\n');
    console.log('Options:');
    console.log('  -s, --session <id>   Use existing session ID');
    console.log('  -t, --timeout <ms>   Timeout in milliseconds (default: 60000)');
    console.log('  -d, --debug          Enable debug logging');
    console.log();
    console.log('Examples:');
    console.log('  npx tsx scripts/quick-send.ts "Draw a box"');
    console.log('  npx tsx scripts/quick-send.ts "Hello" --session sess_abc123');
    process.exit(1);
  }

  console.log('🚀 AIOS Quick Send\n');

  // Initialize SDK
  const sdk = new AIOSAgentSDK({
    busRoot: 'aios_bus',
    notifierType: 'auto',
    debug: options.debug
  });

  try {
    // Health check
    if (options.debug) {
      console.log('Checking AIOS health...');
      const health = await sdk.healthCheck();
      console.log('  Daemon:', health.daemonRunning ? '✓ Running' : '✗ Not running');
      console.log('  Notifier:', health.notifierReady ? '✓ Ready' : '✗ Not ready');
      console.log();
    }

    // Send message
    console.log('📤 Sending:', options.message);
    printDivider();

    const startTime = Date.now();
    let lastStatus = '';

    const result = await sdk.send(options.message, {
      sessionId: options.sessionId,
      waitForCompletion: true,
      timeout: options.timeout,
      onProgress: (status) => {
        if (status !== lastStatus) {
          const icons: Record<string, string> = {
            queued: '⏳',
            processing: '⚙️',
            completed: '✅',
            failed: '❌'
          };
          console.log(`${icons[status] || '⏳'} ${status}...`);
          lastStatus = status;
        }
      }
    });

    const duration = Date.now() - startTime;

    printDivider();
    console.log();

    // Display result
    console.log('📊 Result Summary');
    console.log(`  Session ID: ${result.sessionId}`);
    console.log(`  Mail ID: ${result.mailId}`);
    console.log(`  Duration: ${duration}ms`);
    console.log();

    if (result.receipt) {
      if (result.receipt.success) {
        console.log('✅ Success!\n');

        // Display ASCII preview
        if (result.receipt.snapshot) {
          console.log('🎨 ASCII Preview:');
          console.log();
          const lines = result.receipt.snapshot.split('\n');
          const maxWidth = Math.max(...lines.map(l => l.length));

          console.log('┌' + '─'.repeat(maxWidth + 2) + '┐');
          for (const line of lines) {
            console.log('│ ' + line.padEnd(maxWidth, ' ') + ' │');
          }
          console.log('└' + '─'.repeat(maxWidth + 2) + '┘');
          console.log();
        }

        // Display TML content preview
        if (result.receipt.content) {
          const preview = result.receipt.content.slice(0, 200);
          console.log('📝 TML Content (first 200 chars):');
          console.log(preview + (result.receipt.content.length > 200 ? '...' : ''));
          console.log();
        }
      } else {
        console.log('❌ Processing Failed\n');
        console.log('Error:', result.receipt.error || 'Unknown error');
      }
    } else {
      console.log('⚠️ No receipt received (this should not happen)');
    }

    // Show next steps
    console.log();
    console.log('💡 Next Steps:');
    console.log(`  • Continue session: npx tsx scripts/quick-send.ts "Next message" --session ${result.sessionId}`);
    console.log(`  • Interactive mode: npx tsx scripts/interactive-session.ts --session ${result.sessionId}`);

  } catch (error) {
    console.error();
    console.error('❌ Error:', error instanceof Error ? error.message : String(error));

    if (options.debug && error instanceof Error && error.stack) {
      console.error();
      console.error('Stack trace:');
      console.error(error.stack);
    }

    process.exit(1);
  } finally {
    sdk.dispose();
  }
}

main();
