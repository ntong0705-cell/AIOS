# DevTools Quickstart

```ts
import { AIOSAgentSDK } from '@/services/bridge/sdk/aios-agent-sdk';

const sdk = new AIOSAgentSDK({ busRoot: 'aios_bus' });

// 1. 直接使用 — Direct Channel 会自动连接
//    SDK 从 daemon heartbeat 自动发现端口，无需手动初始化
const sim = await sdk.devtools.simulateFast('<Box>Hello AIOS</Box>');
console.log('Valid:', sim.valid, 'Latency:', sim.latencyMs, 'ms');

// 2. 创建会话检查器
const inspector = sdk.devtools.inspect('sess_001');

// 3. 获取实时性能与指标
const perf = await inspector.getPerformance();
const metrics = await inspector.getAllMetrics(); // 批量获取性能、追踪与 ROI

// 4. 健康检查（包含 directChannel 组件状态）
const health = await sdk.healthCheck();
```

**自动连接机制**：所有 `Fast` 方法（`simulateFast`、`renderFast`、`vfsExec`）在首次调用时会自动尝试连接 Direct Channel。如果 daemon 正在运行，SDK 从 heartbeat 文件发现端口并建立 WebSocket 连接。`simulateFast` 在 Direct Channel 不可用时会自动回退到 legacy `simulate()`（延迟较高）；`renderFast` 和 `vfsExec` 无 legacy 回退，会抛出明确错误。
