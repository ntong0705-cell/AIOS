# AIOS SDK API Reference

Complete API documentation for the AIOS Agent Bridge SDK.

## Table of Contents

- [Installation](#installation)
- [Quick Start](#quick-start)
- [AIOSAgentSDK Class](#aiosagentsdk-class)
- [Types](#types)
- [Error Handling](#error-handling)
- [Examples](#examples)

## Installation

The SDK is included in the AIOS project. Import it from the agent-bridge module:

```typescript
import { AIOSAgentSDK } from '@/services/bridge/sdk';
```

## Quick Start

```typescript
import { AIOSAgentSDK } from '@/services/bridge/sdk';

const sdk = new AIOSAgentSDK();

const result = await sdk.send('Hello AIOS', {
  waitForCompletion: true
});

console.log(result.receipt?.snapshot);
sdk.dispose();
```

## AIOSAgentSDK Class

### Constructor

```typescript
constructor(config?: SDKConfig)
```

Creates a new SDK instance.

#### SDKConfig Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `busRoot` | `string` | `'aios_bus'` | Root directory for the AIOS bus file system |
| `timeout` | `number` | `60000` | Default timeout for operations in milliseconds |
| `notifierType` | `'filesystem' \| 'websocket' \| 'auto'` | `'auto'` | Type of notifier to use |
| `websocketUrl` | `string` | `'ws://localhost:8080'` | WebSocket URL for websocket notifier |
| `debug` | `boolean` | `false` | Enable debug logging |

### Methods

#### send()

```typescript
async send(message: string, options?: SendOptions): Promise<SendResult>
```

Sends a message to AIOS.

**Parameters:**
- `message` - The message to send
- `options` - Send options (see SendOptions below)

**Returns:** `SendResult` object containing mail ID, session ID, and receipt (if waiting)

**Throws:**
- `AIOSAgentTimeoutError` - When waiting for receipt times out
- `AIOSAgentNetworkError` - When there's a network connectivity issue
- `AIOSAgentProcessingError` - When AIOS fails to process the message

**Example:**
```typescript
// Fire and forget
const { mailId, sessionId } = await sdk.send('Task', {
  waitForCompletion: false
});

// Wait for completion
const result = await sdk.send('Task', {
  waitForCompletion: true,
  timeout: 120000,
  onProgress: (status) => console.log(status)
});
```

#### waitForReceipt()

```typescript
async waitForReceipt(mailId: string, timeout?: number): Promise<Receipt>
```

Waits for a receipt to be generated for a specific mail.

**Parameters:**
- `mailId` - The mail ID to wait for
- `timeout` - Optional timeout override in milliseconds

**Returns:** `Receipt` object

**Example:**
```typescript
const { mailId } = await sdk.send('Task', { waitForCompletion: false });
// ... do other work ...
const receipt = await sdk.waitForReceipt(mailId, 60000);
```

#### getSession()

```typescript
async getSession(sessionId: string): Promise<ISession | undefined>
```

Retrieves session information by ID.

**Parameters:**
- `sessionId` - The session ID to retrieve

**Returns:** Session object or undefined if not found

**Example:**
```typescript
const session = await sdk.getSession('sess_abc123');
console.log(session.history);
console.log(session.ui);
```

#### streamSession()

```typescript
async *streamSession(sessionId: string): AsyncGenerator<Receipt>
```

Streams session updates as an async generator.

**Parameters:**
- `sessionId` - The session ID to stream

**Yields:** Receipt objects as they are generated

**Example:**
```typescript
for await (const receipt of sdk.streamSession('sess_abc123')) {
  console.log('New receipt:', receipt.mailId);
  console.log('Snapshot:', receipt.snapshot);
}
```

#### healthCheck()

```typescript
async healthCheck(): Promise<{
  daemonRunning: boolean;
  notifierReady: boolean;
  websocketConnected?: boolean;
  outboxWritable: boolean;
  config: SDKConfig;
}>
```

Checks the health status of the AIOS Agent Bridge SDK.

**Returns:** Health status object

**Example:**
```typescript
const health = await sdk.healthCheck();
if (!health.daemonRunning) {
  console.warn('Daemon not running!');
}
```

#### dispose()

```typescript
async dispose(): Promise<void>
```

Cleans up resources used by the SDK. Should be called when done. **Must be awaited** to ensure clean resource release.

**Example:**
```typescript
const sdk = new AIOSAgentSDK();
try {
  await sdk.send('Hello');
} finally {
  await sdk.dispose();
}
```

## Types

### SendOptions

```typescript
interface SendOptions {
  /** Target session ID. If not provided, a new session will be created. */
  sessionId?: string;

  /** Timeout in milliseconds for the mail processing. @default 60000 */
  timeout?: number;

  /** Priority level for the mail. @default 'normal' */
  priority?: 'low' | 'normal' | 'high';

  /** Additional metadata to attach to the mail. */
  metadata?: Record<string, unknown>;

  /** Whether to wait for the receipt synchronously. @default false */
  sync?: boolean;

  /** Whether to wait for completion (alias for sync). @default false */
  waitForCompletion?: boolean;

  /** Progress callback for tracking mail processing status. */
  onProgress?: (status: 'queued' | 'processing' | 'completed' | 'failed') => void;
}
```

### SendResult

```typescript
interface SendResult {
  /** Unique identifier for the sent mail. */
  mailId: string;

  /** Session ID associated with the mail. */
  sessionId: string;

  /** Timestamp when the mail was accepted. */
  timestamp: number;

  /** The receipt, if sync mode was used and processing completed. */
  receipt?: Receipt;

  /** Current status of the mail. */
  status: 'queued' | 'processing' | 'completed' | 'failed';
}
```

### Receipt

```typescript
interface Receipt {
  mailId: string;
  sessionId: string;
  success: boolean;
  status: 'processing' | 'completed' | 'failed';
  snapshot?: string;    // ASCII rendering
  content?: string;     // TML content
  error?: string;       // Error message if failed
  timestamp: number;
}
```

### ISession

```typescript
interface ISession {
  id: string;
  mode: {
    type: 'BOOT' | 'ROOT' | 'APP' | 'INTERRUPT';
  };
  metabolism: {
    energy: number;  // 0-100
    heat: number;    // Reasoning density
    load: number;    // Complexity
  };
  ui: {
    root: UIComponent;
    focusedId: string;
    theme: string;
    lastUpdated: number;
  };
  history: Array<{
    role: 'user' | 'assistant';
    content: string;
    timestamp: number;
  }>;
  context: {
    debug: boolean;
    lastActivity: number | null;
  };
  turnCount: number;
  tml?: {
    type: 'tml';
    content: string;
    snapshot: string;
    ansi: string;
    metadata: {
      pixelDensity: number;
      visualHeat: number;
      lastUpdated: number;
      traceId: string;
    };
  };
}
```

## Error Handling

The SDK exports several error classes for specific error types:

```typescript
import {
  AIOSAgentError,
  AIOSAgentTimeoutError,
  AIOSAgentNetworkError,
  AIOSAgentProcessingError,
  AIOSAgentInitializationError,
  isAIOSAgentError,
  isAIOSAgentTimeoutError
} from '@/services/bridge/errors';
```

### Error Types

| Error Class | Code | Description |
|-------------|------|-------------|
| `AIOSAgentTimeoutError` | `TIMEOUT` | Operation timed out waiting for receipt |
| `AIOSAgentNetworkError` | `NETWORK_ERROR` | Network/IO error during operation |
| `AIOSAgentProcessingError` | `PROCESSING_ERROR` | AIOS failed to process the message |
| `AIOSAgentInitializationError` | `INITIALIZATION_ERROR` | SDK initialization failed |

### Error Handling Example

```typescript
try {
  const result = await sdk.send('Task', { waitForCompletion: true });
} catch (error) {
  if (isAIOSAgentTimeoutError(error)) {
    console.error(`Timeout after ${error.timeoutMs}ms`);
    console.error(`Mail ID: ${error.mailId}`);
  } else if (error instanceof AIOSAgentNetworkError) {
    console.error('Network error:', error.message);
    console.error('Original error:', error.cause);
  } else if (error instanceof AIOSAgentProcessingError) {
    console.error('AIOS processing failed:', error.message);
    console.error('Receipt error:', error.receiptError);
  } else {
    console.error('Unexpected error:', error);
  }
}
```

## Examples

### Basic Interaction

```typescript
import { AIOSAgentSDK } from '@/services/bridge/sdk';

async function basicInteraction() {
  const sdk = new AIOSAgentSDK();

  try {
    const result = await sdk.send('Draw a box with HELLO', {
      waitForCompletion: true
    });

    if (result.receipt?.success) {
      console.log('Result:');
      console.log(result.receipt.snapshot);
    }
  } finally {
    sdk.dispose();
  }
}
```

### Multi-Turn Conversation

```typescript
async function multiTurnConversation() {
  const sdk = new AIOSAgentSDK();
  let sessionId: string | undefined;

  try {
    // First message
    const result1 = await sdk.send('Draw a box', {
      waitForCompletion: true
    });
    sessionId = result1.sessionId;

    // Continue in same session
    const result2 = await sdk.send('Add text inside', {
      sessionId,
      waitForCompletion: true
    });

    console.log(result2.receipt?.snapshot);
  } finally {
    sdk.dispose();
  }
}
```

### Real-Time Streaming

```typescript
async function streamUpdates() {
  const sdk = new AIOSAgentSDK();

  // Start streaming before sending
  const streamPromise = (async () => {
    for await (const receipt of sdk.streamSession(sessionId)) {
      console.log('Update received:', receipt.mailId);
      console.log(receipt.snapshot);
    }
  })();

  // Send messages
  await sdk.send('Task 1', { sessionId, waitForCompletion: false });
  await sdk.send('Task 2', { sessionId, waitForCompletion: false });

  // Wait for stream
  await streamPromise;
}
```

### Using with Async Dispose

```typescript
async function usingPattern() {
  await using sdk = new AIOSAgentSDK({ debug: true });

  // SDK will be automatically disposed when out of scope
  const result = await sdk.send('Hello', { waitForCompletion: true });
  console.log(result.receipt?.snapshot);
}
```
