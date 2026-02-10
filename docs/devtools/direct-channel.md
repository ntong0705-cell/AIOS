# Direct Channel

Direct Channel 是 AIOS 的开发者快速通道，通过 WebSocket 直接连接到本地守护进程，绕过 LLM 链路的漫长等待。

## 初始化

```ts
// 默认探测 ws://localhost:8081
await sdk.devtools.initializeDirectChannel();
```

## 核心能力

### 1. 极致性能
- **Simulate**: <100ms (传统路径 45s+)
- **Render**: <50ms
- **VFS**: <10ms

### 2. 虚拟文件系统 (VFS)
通过 `vfsExec` 直接访问 AIOS 内部状态：
- `read`: 读取 `/proc/session`, `/sys/debug/...`
- `write`: 实时修改环境变量或热更新代码
- `exec`: 触发系统级命令

### 3. 监控自检
```ts
const stats = await sdk.devtools.getDirectChannelStats();
console.log('Avg Latency:', stats.stats.averageLatencyMs);
```

## 延迟预期

- **快速链路 (Connected)**: 亚秒级，通常 <100ms。
- **Legacy 回退 (Disconnected)**: 依赖 LLM 处理 `EXEC_SYS` 命令，通常 30s-60s。
