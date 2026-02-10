# DevTools Quickstart

```ts
import { AIOSAgentSDK } from '@aios/agent-bridge/sdk';

const sdk = new AIOSAgentSDK({ busRoot: 'aios_bus' });
const inspector = sdk.devtools.inspect('sess_001');

const perf = await inspector.getPerformance();
const traces = await inspector.getConsole();

await sdk.devtools.initializeDirectChannel('ws://localhost:8081');
const sim = await sdk.devtools.simulateFast('<Box>Hello</Box>');
```

推荐顺序：先 `inspect` 读状态，再 `simulateFast` 预演布局。
