# DevTools API

## `AIOSDevTools` (Accessed via `sdk.devtools`)

### 通道管理
- `initializeDirectChannel(url?)`: 激活 WebSocket 直连。
- `isDirectChannelConnected()`: 检查快速路径状态。

### 高速操作 (需 Direct Channel)
- `simulateFast(tml, options?)`: TML 模拟校验（<100ms）。
- `renderFast(tml, options?)`: 本地 ANSI 渲染（<50ms）。
- `vfsExec(path, op, data?)`: 直接操作 AIOS 虚拟文件系统（`read | write | exec`）。

### 诊断与指标
- `inspect(sessionId)`: 获取 `SessionInspector`。
- `getAllMetrics(sessionId)`: 一次性获取所有会话指标（支持缓存）。
- `getDirectChannelStats()`: 查看直连服务器健康度。

### 缓存控制
- `getCacheStats()`: 获取命中率与内存占用。
- `invalidateCache(sessionId)`: 强制清除特定会话缓存。

---

## `SessionInspector`

- `getPerformance()`: 认知负载与物理约束（Window Pressure）。
- `getConsole()`: 神经链路追踪（Neural Traces）。
- `getMetabolicROI()`: 代谢回报率与 Token 效率。
- `getAllMetrics()`: 批量指标获取（推荐）。

## 健康监控

- `sdk.onHealthEvent('component_unhealthy', (e) => ...)`
- `sdk.healthCheck()`: 包含 DevTools 核心组件状态。
