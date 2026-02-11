# AIOS Communication Skill

Communicate with AIOS (AI Operating System) - send messages, manage sessions, and receive ASCII-rendered responses.

## When to Use

Use this skill when you need to:
- Send messages to AIOS and get responses
- Create or continue AIOS sessions
- Debug AIOS communication issues
- Integrate AIOS into your workflow

## Quick Start

### 1. Check Environment

```bash
python .claude/skills/aios-communication/scripts/check-env.py
```

### 2. Send a Quick Message

```bash
npx tsx .claude/skills/aios-communication/scripts/quick-send.ts "Draw a box with HELLO"
```

### 3. Start Interactive Session

```bash
npx tsx .claude/skills/aios-communication/scripts/interactive-session.ts
```

## Core Concepts

### AIOS Architecture

```
┌─────────────┐      .mail file       ┌─────────────┐
│   Your Code │ ────────────────────▶ │  aios_bus/  │
│   (SDK)     │                       │   inbox/    │
│             │ ◀──────────────────── │             │
│             │    .receipt file      │  outbox/    │
└─────────────┘                       └─────────────┘
                                            │
                                            ▼
                                      ┌─────────────┐
                                      │   Daemon    │
                                      │  (Courier)  │
                                      └─────────────┘
```

- **SDK** writes `.mail` files to `aios_bus/inbox/`
- **Daemon** processes mail and writes `.receipt` files to `aios_bus/outbox/`
- **Session** state is stored in `aios_bus/sessions/`

### Session Model

- **Session** = A conversation context
- **Mail** = A single message sent to AIOS
- **Receipt** = The response from AIOS

```typescript
// Create new session (implicit)
const result = await sdk.send('Hello');
// result.sessionId = 'sess_abc123'

// Continue existing session
await sdk.send('Continue', { sessionId: 'sess_abc123' });
```

## Usage Patterns

### Pattern 1: Quick One-Off Task

```typescript
import { AIOSAgentSDK } from '@/services/bridge/sdk';

const sdk = new AIOSAgentSDK();
try {
  const result = await sdk.send('Draw a box', { waitForCompletion: true });
  console.log(result.receipt?.snapshot);
} finally {
  sdk.dispose();
}
```

### Pattern 2: Multi-Turn Conversation

```typescript
const sdk = new AIOSAgentSDK();
let sessionId: string | undefined;

try {
  // First message
  const r1 = await sdk.send('Create a dashboard', { waitForCompletion: true });
  sessionId = r1.sessionId;

  // Continue with context
  const r2 = await sdk.send('Add a status section', {
    sessionId,
    waitForCompletion: true
  });

  console.log(r2.receipt?.snapshot);
} finally {
  sdk.dispose();
}
```

### Pattern 3: Fire and Forget

```typescript
// Send without waiting
const { mailId, sessionId } = await sdk.send('Background task', {
  waitForCompletion: false
});

// ... do other work ...

// Check result later
const receipt = await sdk.waitForReceipt(mailId, 60000);
```

### Pattern 4: Real-Time Streaming

```typescript
// Stream all receipts for a session
for await (const receipt of sdk.streamSession(sessionId)) {
  updateUI(receipt.snapshot);
}
```

## SDK API Reference

### Constructor

```typescript
const sdk = new AIOSAgentSDK({
  busRoot: 'aios_bus',           // Bus directory path
  timeout: 60000,                // Default timeout (ms)
  notifierType: 'auto',          // 'auto' | 'filesystem' | 'websocket'
  websocketUrl: 'ws://localhost:8080',
  debug: false                   // Enable debug logging
});
```

### Methods

| Method | Description |
|--------|-------------|
| `send(message, options)` | Send a message to AIOS |
| `waitForReceipt(mailId, timeout)` | Wait for a specific receipt |
| `getSession(sessionId)` | Get session state |
| `streamSession(sessionId)` | Stream session updates |
| `healthCheck()` | Check system health |
| `dispose()` | Cleanup resources |

### Send Options

```typescript
await sdk.send('Hello', {
  sessionId: 'sess_abc123',      // Continue existing session
  waitForCompletion: true,       // Wait for receipt
  timeout: 120000,               // Override timeout
  onProgress: (status) => {      // Progress callback
    console.log(status);         // 'queued' | 'processing' | 'completed' | 'failed'
  }
});
```

## Error Handling

### Common Errors

```typescript
import {
  AIOSAgentTimeoutError,
  AIOSAgentNetworkError,
  AIOSAgentProcessingError,
  isAIOSAgentTimeoutError
} from '@/services/bridge/errors';

try {
  await sdk.send('Task', { waitForCompletion: true });
} catch (error) {
  if (isAIOSAgentTimeoutError(error)) {
    // Try to recover receipt
    const receipt = await sdk.waitForReceipt(error.mailId, 30000);
  } else if (error instanceof AIOSAgentNetworkError) {
    // Check directory permissions
  } else if (error instanceof AIOSAgentProcessingError) {
    // Check API key and provider status
  }
}
```

### Retry Pattern

```typescript
async function withRetry(operation, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation();
    } catch (error) {
      const isRetryable = error instanceof AIOSAgentNetworkError ||
                         error.receiptError?.includes('rate limit');
      if (!isRetryable || i === maxRetries - 1) throw error;

      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, i)));
    }
  }
}
```

## Scripts Reference

### check-env.py

Checks if AIOS environment is ready.

```bash
python .claude/skills/aios-communication/scripts/check-env.py
```

Checks:
- `.env.local` exists with API key
- `node_modules` installed
- `aios_bus/` directory structure
- Daemon running
- SDK importable

### quick-send.ts

Send a single message and display result.

```bash
npx tsx .claude/skills/aios-communication/scripts/quick-send.ts "Your message" [options]

Options:
  -s, --session <id>   Use existing session
  -t, --timeout <ms>   Timeout (default: 60000)
  -d, --debug          Enable debug logging
```

### interactive-session.ts

Interactive multi-turn conversation.

```bash
npx tsx .claude/skills/aios-communication/scripts/interactive-session.ts [options]

Options:
  -s, --session <id>   Use specific session
  -r, --resume         Resume last session
  -d, --debug          Enable debug logging

Commands:
  /help      Show help
  /history   Show conversation history
  /clear     Clear screen
  /save      Save session
  /exit      Exit
```

### diagnose.ts

Diagnose and fix common issues.

```bash
npx tsx .claude/skills/aios-communication/scripts/diagnose.ts [options]

Options:
  -f, --fix       Auto-fix issues
  -v, --verbose   Verbose output
```

## Troubleshooting

### "Daemon not running"

```bash
# Start the daemon
npx tsx scripts/aios-enhanced-daemon.ts
```

### "Timeout waiting for receipt"

1. Check daemon is running
2. Increase timeout: `--timeout 120000`
3. Check API key is valid

### "Cannot write to inbox"

```bash
# Fix permissions (Linux/Mac)
chmod -R 755 aios_bus/

# On Windows, check folder properties or use PowerShell:
# icacls aios_bus /grant Everyone:F
```

### Windows-Specific Notes

**Using Git Bash or PowerShell:**
The scripts work best in Git Bash or PowerShell on Windows. CMD may have issues with some commands.

**"pgrep not recognized" error in diagnose.ts:**
This is expected on Windows. The script will automatically use Windows-compatible commands.

**"WebSocket connection failed" message:**
This is normal - the SDK gracefully falls back to filesystem polling. The message appears because the optional WebSocket notifier couldn't connect, but functionality is not affected.

**Session history location:**
Session history is stored in `~/.aios-session-history.json` (user's home directory).

### "API key invalid"

1. Check `.env.local` exists
2. Verify `SILICONFLOW_API_KEY`, `OPENAI_API_KEY`, or `NVIDIA_API_KEY`
3. Verify key at provider dashboard

## Environment Variables

Create `.env.local` in project root:

```bash
# SiliconFlow (recommended)
SILICONFLOW_API_KEY=your_key_here
AIOS_BASE_URL=https://api.siliconflow.cn/v1

# Or OpenAI
OPENAI_API_KEY=your_key_here

# Or NVIDIA
NVIDIA_API_KEY=your_key_here
```

## File Structure

```
aios_bus/
├── inbox/          # Incoming mail (.mail files)
├── processing/     # Currently processing
├── outbox/         # Completed receipts (.receipt files)
├── sessions/       # Session state (.json files)
├── logs/           # Processing logs
└── callbacks/      # Notification callbacks
```

## Advanced Topics

### Custom Notifier

```typescript
const sdk = new AIOSAgentSDK({
  notifierType: 'filesystem'  // Most reliable
});
```

### Session Persistence

```typescript
// Save session ID
const result = await sdk.send('Hello', { waitForCompletion: true });
localStorage.setItem('aios_session', result.sessionId);

// Restore session
const savedId = localStorage.getItem('aios_session');
await sdk.send('Continue', { sessionId: savedId });
```

### Health Monitoring

```typescript
const health = await sdk.healthCheck();
console.log({
  daemonRunning: health.daemonRunning,
  notifierReady: health.notifierReady,
  outboxWritable: health.outboxWritable
});
```

## References

- [SDK API Reference](references/SDK-API.md) - Complete API documentation
- [Error Codes](references/ERROR-CODES.md) - Error reference and solutions
- [Best Practices](references/BEST-PRACTICES.md) - Patterns and guidelines

## Templates

- [Basic Interaction](assets/templates/basic-interaction.ts) - Minimal example
- [Multi-Session](assets/templates/multi-session.ts) - Session management
- [Error Handling](assets/templates/error-handling.ts) - Error handling patterns

## Tips

1. **Always dispose** the SDK when done to free resources
2. **Reuse sessions** for context-aware conversations
3. **Use try-finally** to ensure cleanup
4. **Enable debug** mode when troubleshooting
5. **Check health** before critical operations
6. **Handle timeouts** gracefully with retry logic
