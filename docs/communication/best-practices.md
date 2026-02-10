# Communication Best Practices

1. 默认异步：优先 mail/receipt，避免阻塞式长调用。
2. 强制会话：生产环境始终显式传 `sessionId`。
3. 错误分层：区分网络错误、总线错误、回执语义错误。
4. 可观测性：记录 `mailId/sessionId/latency/status`。
5. 资源清理：`try/finally` 中调用 `await sdk.dispose()`（必须 await）。
6. CLI 脚本：用 `main().then(() => process.exit(0))` 确保进程退出。
