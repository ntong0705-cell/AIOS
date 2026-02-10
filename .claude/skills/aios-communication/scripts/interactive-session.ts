#!/usr/bin/env tsx
/**
 * AIOS Interactive Session
 *
 * Interactive multi-turn conversation with AIOS.
 * Supports session save/restore and real-time progress display.
 *
 * Usage: npx tsx scripts/interactive-session.ts [--session <id>] [--resume]
 */

import { AIOSAgentSDK } from '../../../../src/services/bridge/sdk';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

interface SessionHistory {
  sessionId: string;
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
    timestamp: number;
  }>;
  lastAccessed: number;
}

// Store session history in user's home directory or project root
const SESSION_HISTORY_FILE = path.join(
  process.env.HOME || process.env.USERPROFILE || process.cwd(),
  '.aios-session-history.json'
);

function parseArgs(): { sessionId?: string; resume: boolean; debug: boolean } {
  const args = process.argv.slice(2);
  const options = { sessionId: undefined as string | undefined, resume: false, debug: false };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--session' || arg === '-s') {
      options.sessionId = args[++i];
    } else if (arg === '--resume' || arg === '-r') {
      options.resume = true;
    } else if (arg === '--debug' || arg === '-d') {
      options.debug = true;
    }
  }

  return options;
}

function loadSessionHistory(): SessionHistory | null {
  try {
    if (fs.existsSync(SESSION_HISTORY_FILE)) {
      const content = fs.readFileSync(SESSION_HISTORY_FILE, 'utf-8');
      return JSON.parse(content);
    }
  } catch {
    // Ignore errors
  }
  return null;
}

function saveSessionHistory(history: SessionHistory): void {
  try {
    fs.writeFileSync(SESSION_HISTORY_FILE, JSON.stringify(history, null, 2));
  } catch {
    // Ignore errors
  }
}

function clearScreen(): void {
  console.clear();
}

function printHeader(sessionId: string): void {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║           🤖 AIOS Interactive Session                        ║');
  console.log(`║           Session: ${sessionId.slice(0, 30).padEnd(30)} ║`);
  console.log('╠══════════════════════════════════════════════════════════════╣');
  console.log('║  Commands: /help, /history, /clear, /save, /exit             ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log();
}

function printHelp(): void {
  console.log();
  console.log('Available Commands:');
  console.log('  /help      - Show this help message');
  console.log('  /history   - Show conversation history');
  console.log('  /clear     - Clear the screen');
  console.log('  /save      - Save session to file');
  console.log('  /exit      - Exit the session');
  console.log();
  console.log('Tips:');
  console.log('  • Type your message and press Enter to send');
  console.log('  • Use Ctrl+C to exit at any time');
  console.log('  • Session is auto-saved after each message');
  console.log();
}

function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString();
}

async function promptUser(rl: readline.Interface): Promise<string> {
  return new Promise((resolve) => {
    rl.question('You: ', (answer) => {
      resolve(answer);
    });
  });
}

async function sendMessage(
  sdk: AIOSAgentSDK,
  message: string,
  sessionId: string,
  timeout: number
): Promise<{ success: boolean; snapshot?: string; content?: string; error?: string }> {
  const startTime = Date.now();
  let spinner = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
  let spinnerIdx = 0;
  let spinnerInterval: NodeJS.Timeout | null = null;
  let status = 'queued';

  // Start spinner
  process.stdout.write('AIOS: ' + spinner[0] + ' Thinking...');
  spinnerInterval = setInterval(() => {
    spinnerIdx = (spinnerIdx + 1) % spinner.length;
    process.stdout.write('\rAIOS: ' + spinner[spinnerIdx] + ' ' + getStatusText(status));
  }, 100);

  function getStatusText(s: string): string {
    switch (s) {
      case 'queued': return 'Queued...   ';
      case 'processing': return 'Thinking... ';
      case 'completed': return 'Done!      ';
      case 'failed': return 'Failed!    ';
      default: return 'Working...  ';
    }
  }

  try {
    const result = await sdk.send(message, {
      sessionId,
      waitForCompletion: true,
      timeout,
      onProgress: (s) => {
        status = s;
      }
    });

    if (spinnerInterval) clearInterval(spinnerInterval);
    process.stdout.write('\rAIOS: ✓ Done!                    \n');

    if (result.receipt?.success) {
      return {
        success: true,
        snapshot: result.receipt.snapshot,
        content: result.receipt.content
      };
    } else {
      return {
        success: false,
        error: result.receipt?.error || 'Unknown error'
      };
    }
  } catch (error) {
    if (spinnerInterval) clearInterval(spinnerInterval);
    process.stdout.write('\rAIOS: ✗ Failed!                  \n');
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

function displaySnapshot(snapshot: string): void {
  const lines = snapshot.split('\n');
  const maxWidth = Math.max(...lines.map(l => l.length));

  console.log();
  console.log('┌' + '─'.repeat(maxWidth + 2) + '┐');
  for (const line of lines.slice(0, 20)) { // Limit to 20 lines
    console.log('│ ' + line.padEnd(maxWidth, ' ') + ' │');
  }
  if (lines.length > 20) {
    console.log('│ ' + `... (${lines.length - 20} more lines)`.padEnd(maxWidth, ' ') + ' │');
  }
  console.log('└' + '─'.repeat(maxWidth + 2) + '┘');
  console.log();
}

async function main() {
  const options = parseArgs();

  console.log('🚀 AIOS Interactive Session\n');

  // Determine session ID
  let sessionId = options.sessionId;
  let history: SessionHistory | null = null;

  if (options.resume && !sessionId) {
    history = loadSessionHistory();
    if (history) {
      sessionId = history.sessionId;
      console.log(`📂 Resuming session: ${sessionId}`);
      console.log(`   Previous messages: ${history.messages.length}`);
      console.log(`   Last accessed: ${new Date(history.lastAccessed).toLocaleString()}`);
      console.log();
    }
  }

  if (!sessionId) {
    sessionId = `sess_${Date.now().toString(36)}`;
    console.log(`🆕 New session: ${sessionId}`);
    history = { sessionId, messages: [], lastAccessed: Date.now() };
    console.log();
  }

  // Initialize SDK
  const sdk = new AIOSAgentSDK({
    busRoot: 'aios_bus',
    notifierType: 'auto',
    debug: options.debug
  });

  // Health check
  try {
    const health = await sdk.healthCheck();
    if (!health.daemonRunning) {
      console.log('⚠️  Warning: Daemon does not appear to be running');
      console.log('   Start it with: npx tsx scripts/aios-enhanced-daemon.ts');
      console.log();
    }
  } catch {
    // Ignore health check errors
  }

  // Create readline interface
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  // Handle Ctrl+C gracefully
  process.on('SIGINT', () => {
    console.log('\n\n👋 Goodbye!');
    rl.close();
    sdk.dispose();
    process.exit(0);
  });

  clearScreen();
  printHeader(sessionId);

  if (history && history.messages.length > 0) {
    console.log('📜 Previous Messages:');
    for (const msg of history.messages.slice(-5)) {
      const time = formatTimestamp(msg.timestamp);
      if (msg.role === 'user') {
        console.log(`   [${time}] You: ${msg.content.slice(0, 50)}${msg.content.length > 50 ? '...' : ''}`);
      } else {
        console.log(`   [${time}] AIOS: ${msg.content.slice(0, 50)}${msg.content.length > 50 ? '...' : ''}`);
      }
    }
    console.log();
  }

  // Main loop
  while (true) {
    const input = await promptUser(rl);
    const trimmed = input.trim();

    if (!trimmed) continue;

    // Handle commands
    if (trimmed.startsWith('/')) {
      const command = trimmed.toLowerCase();

      switch (command) {
        case '/help':
          printHelp();
          break;

        case '/history':
          if (history && history.messages.length > 0) {
            console.log('\n📜 Conversation History:');
            for (const msg of history.messages) {
              const time = formatTimestamp(msg.timestamp);
              const role = msg.role === 'user' ? 'You' : 'AIOS';
              console.log(`\n[${time}] ${role}:`);
              console.log(msg.content);
            }
            console.log();
          } else {
            console.log('\nNo history yet.\n');
          }
          break;

        case '/clear':
          clearScreen();
          printHeader(sessionId);
          break;

        case '/save':
          if (history) {
            saveSessionHistory(history);
            console.log('\n💾 Session saved.\n');
          }
          break;

        case '/exit':
        case '/quit':
          console.log('\n👋 Goodbye!');
          if (history) {
            saveSessionHistory(history);
          }
          rl.close();
          sdk.dispose();
          return;

        default:
          console.log(`\nUnknown command: ${trimmed}`);
          console.log('Type /help for available commands.\n');
      }
      continue;
    }

    // Send message to AIOS
    const result = await sendMessage(sdk, trimmed, sessionId, 120000);

    if (result.success) {
      // Update history
      if (!history) {
        history = { sessionId, messages: [], lastAccessed: Date.now() };
      }
      history.messages.push({ role: 'user', content: trimmed, timestamp: Date.now() });

      if (result.snapshot) {
        displaySnapshot(result.snapshot);
        history.messages.push({
          role: 'assistant',
          content: result.snapshot,
          timestamp: Date.now()
        });
      } else if (result.content) {
        console.log('\nAIOS:', result.content.slice(0, 500));
        if (result.content.length > 500) {
          console.log('... (truncated)');
        }
        console.log();
        history.messages.push({
          role: 'assistant',
          content: result.content,
          timestamp: Date.now()
        });
      }

      history.lastAccessed = Date.now();
      saveSessionHistory(history);
    } else {
      console.log('\n❌ Error:', result.error);
      console.log();
    }
  }
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
