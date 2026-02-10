# Communication Quickstart

```ts
import { AIOSAgentSDK } from '@/services/bridge/sdk/aios-agent-sdk';

const sdk = new AIOSAgentSDK({
  busRoot: 'aios_bus',
  notifierType: 'auto', // websocket if available, else filesystem
  timeout: 60000,
});

try {
  // send() 会自动检测守护进程，未运行时自动启动（首次 ~4s，后续 ~0ms）
  const result = await sdk.send('Draw a box', {
    waitForCompletion: true,
    sessionId: 'sess_demo',
  });

  // Type-safe receipt parsing
  const { success, data } = sdk.parseReceipt<{ status: string }>(result.receipt!);
  if (success) {
    console.log('Result:', data.status);
    console.log('Snapshot:', result.receipt?.snapshot);
  }
} finally {
  // dispose() 是 async，必须 await 以确保干净退出
  await sdk.dispose();
}
```

无需手动启动守护进程。SDK 在 `send()` 时通过心跳文件（`aios_bus/.daemon.heartbeat`）自动检测守护进程状态，未运行时自动拉起。确保 `aios_bus/` 目录可读写即可。
