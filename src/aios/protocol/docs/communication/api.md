# Communication API

## `new AIOSAgentSDK(config?)`

- `busRoot`: 总线目录，默认 `aios_bus`
- `timeout`: 默认超时（ms），默认 `60000`
- `notifierType`: `auto | filesystem | websocket`

## `send(message, options?)`

- `sessionId`: 会话 ID
- `waitForCompletion`: 是否等待回执
- `timeout`: 本次调用超时
- `onProgress`: 进度回调（`queued -> processing -> completed/failed`）

## `waitForReceipt(mailId, timeout?)`

用于 fire-and-forget 模式后补拉回执。

## `getSession(sessionId)`

读取会话状态与历史。

## `streamSession(sessionId)`

异步流式读取回执更新。

## `healthCheck()`

关键字段：
- `daemonRunning`
- `notifierReady`
- `outboxWritable`
