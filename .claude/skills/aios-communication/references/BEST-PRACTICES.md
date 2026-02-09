# AIOS Communication Best Practices

Guidelines for effective and reliable AIOS communication.

## Table of Contents

- [Session Management](#session-management)
- [Error Handling](#error-handling)
- [Performance](#performance)
- [Message Design](#message-design)
- [Debugging](#debugging)

## Session Management

### Reuse Sessions for Context

Maintain context across multiple interactions by reusing session IDs:

```typescript
// ❌ Bad: New session for each message
const result1 = await sdk.send('Draw a box');
const result2 = await sdk.send('Add text');  // No context from first message

// ✅ Good: Reuse session ID
const result1 = await sdk.send('Draw a box', { waitForCompletion: true });
const result2 = await sdk.send('Add text', {
  sessionId: result1.sessionId,  // Maintains context
  waitForCompletion: true
});
```

### Session Persistence

Save session IDs for later use:

```typescript
import * as fs from 'fs';

// Save session
const result = await sdk.send('Hello', { waitForCompletion: true });
fs.writeFileSync('session.json', JSON.stringify({
  sessionId: result.sessionId,
  timestamp: Date.now()
}));

// Later: restore session
const saved = JSON.parse(fs.readFileSync('session.json', 'utf-8'));
const result2 = await sdk.send('Continue', {
  sessionId: saved.sessionId,
  waitForCompletion: true
});
```

### Session Cleanup

Sessions accumulate history. For long-running applications:

```typescript
// Check session size periodically
const session = await sdk.getSession(sessionId);
if (session && session.history.length > 50) {
  console.log('Session getting large, consider starting fresh');
  // Start new session for next major task
}
```

## Error Handling

### Always Use try-finally

Ensure SDK resources are cleaned up:

```typescript
const sdk = new AIOSAgentSDK();

try {
  const result = await sdk.send('Task', { waitForCompletion: true });
  // Process result
} catch (error) {
  // Handle error
} finally {
  sdk.dispose();  // Always cleanup
}
```

### Graceful Degradation

Handle specific errors appropriately:

```typescript
try {
  const result = await sdk.send('Task', { waitForCompletion: true });
} catch (error) {
  if (isAIOSAgentTimeoutError(error)) {
    // Try to recover receipt
    const receipt = await sdk.waitForReceipt(error.mailId, 30000);
    if (receipt) {
      return receipt;
    }
    // Or retry
    return await retryWithBackoff(() => sdk.send('Task'));
  }

  if (error instanceof AIOSAgentNetworkError) {
    // Check connectivity, maybe use cached response
    return await getCachedResponse();
  }

  throw error;  // Re-throw unexpected errors
}
```

### Retry with Exponential Backoff

```typescript
async function withRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 3,
  baseDelay = 1000
): Promise<T> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation();
    } catch (error) {
      const isRetryable = error instanceof AIOSAgentNetworkError ||
                         (error instanceof AIOSAgentProcessingError &&
                          error.receiptError?.includes('rate limit'));

      if (!isRetryable || i === maxRetries - 1) {
        throw error;
      }

      const delay = baseDelay * Math.pow(2, i);
      console.log(`Retry ${i + 1}/${maxRetries} in ${delay}ms...`);
      await new Promise(r => setTimeout(r, delay));
    }
  }

  throw new Error('Max retries exceeded');
}
```

## Performance

### Use Fire-and-Forget for Non-Critical Tasks

```typescript
// Don't wait if you don't need the result immediately
const { mailId, sessionId } = await sdk.send('Background task', {
  waitForCompletion: false
});

// ... do other work ...

// Check result later
const receipt = await sdk.waitForReceipt(mailId, 30000);
```

### Batch Multiple Operations

```typescript
// ❌ Bad: Sequential waits
for (const task of tasks) {
  await sdk.send(task, { waitForCompletion: true });
}

// ✅ Good: Parallel sends, sequential waits
const sends = await Promise.all(
  tasks.map(task => sdk.send(task, { waitForCompletion: false }))
);

const receipts = await Promise.all(
  sends.map(s => sdk.waitForReceipt(s.mailId))
);
```

### Stream for Real-Time Updates

```typescript
// For real-time UI updates
const stream = sdk.streamSession(sessionId);

// Process updates as they arrive
(async () => {
  for await (const receipt of stream) {
    updateUI(receipt.snapshot);
  }
})();

// Send messages without blocking
await sdk.send('Task 1', { sessionId, waitForCompletion: false });
await sdk.send('Task 2', { sessionId, waitForCompletion: false });
```

### Appropriate Timeouts

```typescript
// Short timeout for simple tasks
const quickResult = await sdk.send('Simple query', {
  waitForCompletion: true,
  timeout: 10000  // 10 seconds
});

// Longer timeout for complex generation
const complexResult = await sdk.send('Generate complex UI', {
  waitForCompletion: true,
  timeout: 120000  // 2 minutes
});
```

## Message Design

### Be Specific

```typescript
// ❌ Vague
await sdk.send('Make it better');

// ✅ Specific
await sdk.send('Add a red border to the box and center the text');
```

### Use Structured Requests

```typescript
// For complex tasks, break into steps
const steps = [
  'Create a box with width 40 and height 10',
  'Add the title "Dashboard" at the top',
  'Add three sections below: Status, Tasks, Settings'
];

let sessionId: string | undefined;
for (const step of steps) {
  const result = await sdk.send(step, {
    sessionId,
    waitForCompletion: true
  });
  sessionId = result.sessionId;
  console.log(`Completed: ${step}`);
}
```

### Reference Previous State

```typescript
// Reference what's already on screen
const result = await sdk.send('Change the box border to double lines', {
  sessionId: existingSessionId,
  waitForCompletion: true
});
```

## Debugging

### Enable Debug Mode During Development

```typescript
const sdk = new AIOSAgentSDK({
  debug: process.env.NODE_ENV === 'development'
});
```

### Log Session State

```typescript
async function logSessionState(sdk: AIOSAgentSDK, sessionId: string) {
  const session = await sdk.getSession(sessionId);
  if (session) {
    console.log('Session State:', {
      id: session.id,
      turnCount: session.turnCount,
      mode: session.mode.type,
      historyLength: session.history.length,
      lastUpdated: new Date(session.ui.lastUpdated).toISOString()
    });
  }
}
```

### Monitor Progress

```typescript
const result = await sdk.send('Complex task', {
  waitForCompletion: true,
  onProgress: (status) => {
    // Update progress bar, spinner, etc.
    updateProgressBar(status);
  }
});
```

### Health Check Before Operations

```typescript
async function ensureHealthy(sdk: AIOSAgentSDK): Promise<boolean> {
  const health = await sdk.healthCheck();

  if (!health.daemonRunning) {
    console.error('Daemon not running! Start with:');
    console.error('  npx tsx scripts/aios-enhanced-daemon.ts');
    return false;
  }

  if (!health.outboxWritable) {
    console.error('Cannot write to outbox! Check permissions.');
    return false;
  }

  return true;
}

// Use before operations
if (!(await ensureHealthy(sdk))) {
  process.exit(1);
}
```

## Security

### Protect API Keys

```typescript
// ❌ Bad: Hardcoded key
const sdk = new AIOSAgentSDK({ apiKey: 'sk-...' });

// ✅ Good: Environment variable
// .env.local
// SILICONFLOW_API_KEY=sk-...

// SDK reads from env automatically
const sdk = new AIOSAgentSDK();
```

### Validate Input

```typescript
function validateMessage(message: string): void {
  if (!message || message.trim().length === 0) {
    throw new Error('Message cannot be empty');
  }

  if (message.length > 10000) {
    throw new Error('Message too long (max 10000 chars)');
  }
}

// Use before sending
validateMessage(userInput);
await sdk.send(userInput, { waitForCompletion: true });
```

## Testing

### Mock SDK for Unit Tests

```typescript
// test/mocks/aios-sdk.ts
export class MockAIOSAgentSDK {
  send = jest.fn().mockResolvedValue({
    mailId: 'test-mail-id',
    sessionId: 'test-session',
    status: 'completed',
    receipt: {
      success: true,
      snapshot: 'Mock snapshot'
    }
  });

  dispose = jest.fn();
}

// In test
import { MockAIOSAgentSDK } from './mocks/aios-sdk';

jest.mock('@/aios/agent-bridge/sdk', () => ({
  AIOSAgentSDK: MockAIOSAgentSDK
}));
```

### Integration Test Pattern

```typescript
describe('AIOS Integration', () => {
  let sdk: AIOSAgentSDK;

  beforeEach(() => {
    sdk = new AIOSAgentSDK({ debug: true });
  });

  afterEach(() => {
    sdk.dispose();
  });

  test('basic interaction', async () => {
    const result = await sdk.send('Draw a box', {
      waitForCompletion: true,
      timeout: 30000
    });

    expect(result.status).toBe('completed');
    expect(result.receipt?.success).toBe(true);
    expect(result.receipt?.snapshot).toBeDefined();
  });
});
```

## Common Patterns

### Chat Interface

```typescript
class AIOSChat {
  private sdk: AIOSAgentSDK;
  private sessionId?: string;

  constructor() {
    this.sdk = new AIOSAgentSDK();
  }

  async send(message: string): Promise<string> {
    const result = await this.sdk.send(message, {
      sessionId: this.sessionId,
      waitForCompletion: true
    });

    this.sessionId = result.sessionId;

    if (result.receipt?.success) {
      return result.receipt.snapshot || 'No output';
    }

    throw new Error(result.receipt?.error || 'Unknown error');
  }

  dispose() {
    this.sdk.dispose();
  }
}
```

### Task Queue

```typescript
class AIOSTaskQueue {
  private sdk: AIOSAgentSDK;
  private queue: Array<{ task: string; resolve: Function; reject: Function }> = [];
  private processing = false;

  constructor() {
    this.sdk = new AIOSAgentSDK();
  }

  async add(task: string): Promise<Receipt> {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject });
      this.processQueue();
    });
  }

  private async processQueue() {
    if (this.processing || this.queue.length === 0) return;

    this.processing = true;
    const { task, resolve, reject } = this.queue.shift()!;

    try {
      const result = await this.sdk.send(task, { waitForCompletion: true });
      resolve(result.receipt);
    } catch (error) {
      reject(error);
    } finally {
      this.processing = false;
      this.processQueue();
    }
  }
}
```

## Summary Checklist

Before deploying AIOS communication:

- [ ] SDK properly disposed in all code paths
- [ ] Timeouts configured appropriately
- [ ] Error handling covers all error types
- [ ] Session reuse implemented for context
- [ ] Health check on startup
- [ ] Debug logging configurable
- [ ] API keys in environment variables
- [ ] Input validation in place
- [ ] Retry logic for transient failures
- [ ] Progress callbacks for long operations
