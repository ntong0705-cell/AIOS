# DevTools API

## `AIOSDevTools` (Accessed via `sdk.devtools`)

### 通道管理
- `tryAutoConnect()`: 自动发现并连接 Direct Channel（不抛异常，静默降级）。由 `Fast` 方法内部自动调用。
- `initializeDirectChannel(url?)`: 手动激活 WebSocket 直连（可选，一般无需调用）。
- `isDirectChannelConnected()`: 检查快速路径状态。
- `dispose()`: 断开 Direct Channel，释放 SessionManager 和缓存资源。

### 高速操作 (自动连接 Direct Channel)
- `simulateFast(tml, options?)`: TML 模拟校验（<100ms）。Direct Channel 不可用时自动回退到 legacy `simulate()`。
- `renderFast(tml, options?)`: 本地 ANSI 渲染（<50ms）。Direct Channel 不可用时抛出错误。
- `vfsExec(path, op, data?)`: 直接操作 AIOS 虚拟文件系统（`read | write | exec`）。Direct Channel 不可用时抛出错误。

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

- `sdk.healthCheck()`: 包含 `directChannel` 组件状态（`healthy` / `unhealthy`）。
- `sdk.onHealthEvent('component_unhealthy', (e) => ...)`

## Daemon Manager 工具函数

- `readHeartbeat(busRoot)`: 读取 heartbeat 文件，返回 `HeartbeatData | null`（含 `directChannelPort`）。
- `isDaemonAlive(busRoot)`: 检查 daemon 是否存活。
- `ensureDaemon(busRoot)`: 确保 daemon 运行（不在则自动启动）。
