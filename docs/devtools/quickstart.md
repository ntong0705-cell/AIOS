# DevTools Quickstart

```ts
import { AIOSAgentSDK } from '@/services/bridge/sdk/aios-agent-sdk';

const sdk = new AIOSAgentSDK({ busRoot: 'aios_bus' });

// 1. 初始化 Direct Channel (推荐，开启 <100ms 快速路径)
// 默认尝试连接 ws://localhost:8081
await sdk.devtools.initializeDirectChannel();

// 2. 创建会话检查器
const inspector = sdk.devtools.inspect('sess_001');

// 3. 获取实时性能与指标
const perf = await inspector.getPerformance();
const metrics = await inspector.getAllMetrics(); // 批量获取性能、追踪与 ROI

// 4. 高速 TML 预演 (无需 LLM)
const sim = await sdk.devtools.simulateFast('<Box>Hello AIOS</Box>');
console.log('Valid:', sim.valid, 'Latency:', sim.latencyMs, 'ms');
```

**推荐顺序**：先调用 `initializeDirectChannel`，后续所有 `Fast` 结尾的方法都会自动走高速通道。如果 Direct Channel 未连接，`simulate` 等传统方法仍可作为 fallback 使用（但延迟较高）。
