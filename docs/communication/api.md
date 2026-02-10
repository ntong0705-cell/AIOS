# Communication API

## `new AIOSAgentSDK(config?)`

- `busRoot`: 总线目录，默认 `aios_bus`
- `timeout`: 默认超时（ms），默认 `60000`
- `notifierType`: `auto | filesystem | websocket` (推荐 `auto`)
- `websocketUrl`: 守护进程 WebSocket 地址，默认 `ws://localhost:8080`
- `debug`: 开启调试日志

## `send(message, options?)`

- `sessionId`: 会话 ID
- `waitForCompletion` / `sync`: 是否等待回执（二者等效）
- `timeout`: 本次调用超时
- `onProgress`: 进度回调（`queued -> processing -> completed/failed`）

## `parseReceipt<T>(receipt)`

核心解析工具，支持：
- **新格式**: 自动提取 `receipt.data` 中的结构化 JSON
- **旧格式**: 自动从 Markdown 代码块中提取并解析 JSON
- **类型安全**: 支持范型 `T` 约束返回数据

## `healthCheck()`

返回 10+ 项核心指标，包括：
- `status`: `healthy | degraded | unhealthy`
- `daemonRunning`: 守护进程状态
- `performance`: `latencyMs`, `throughput`, `errorRate`
- `memory`: SDK 内存占用
- `outboxWritable`: 文件系统权限检查

## `onHealthEvent(event, handler)`

响应式监控事件：
- `component_unhealthy`: 组件状态异常
- `request_slow`: 响应延迟超过阈值
- `error_rate_high`: 错误率激增

## `waitForReceipt(mailId, timeout?)`

用于 fire-and-forget 模式后补拉回执。

## `getSession(sessionId)`

读取会话状态与历史（返回 `ISession`）。

## `streamSession(sessionId)`

异步生成器，实时流式读取该会话产生的所有回执。

```ts
for await (const receipt of sdk.streamSession('sess_123')) {
  console.log('New update:', receipt.snapshot);
}
```
