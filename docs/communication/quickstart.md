# Communication Quickstart

```ts
import { AIOSAgentSDK } from '@/services/bridge/sdk/aios-agent-sdk';

const sdk = new AIOSAgentSDK({
  busRoot: 'aios_bus',
  notifierType: 'auto', // websocket if available, else filesystem
  timeout: 60000,
});

try {
  // Send message and wait for structured response
  const result = await sdk.send('Draw a box', {
    waitForCompletion: true,
    sessionId: 'sess_demo',
  });
  
  // New: Type-safe receipt parsing
  const { success, data } = sdk.parseReceipt<{ status: string }>(result.receipt!);
  if (success) {
    console.log('Result:', data.status);
    console.log('Snapshot:', result.receipt?.snapshot);
  }
} finally {
  // Always dispose to clean up file watchers and health monitors
  sdk.dispose();
}
```

前置条件：启动守护进程，确保 `aios_bus/inbox` 与 `aios_bus/outbox` 可读写。推荐优先使用 `auto` 模式以利用低延迟 WebSocket 通信。
