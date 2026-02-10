# Communication Quickstart

```ts
import { AIOSAgentSDK } from '@/aios/agent-bridge/sdk';

const sdk = new AIOSAgentSDK({
  busRoot: 'aios_bus',
  notifierType: 'filesystem',
  timeout: 60000,
});

try {
  const res = await sdk.send('Draw a box', {
    waitForCompletion: true,
    sessionId: 'sess_demo',
  });
  console.log(res.receipt?.snapshot);
} finally {
  sdk.dispose();
}
```

前置条件：启动守护进程，确保 `aios_bus/inbox` 与 `aios_bus/outbox` 可读写。
