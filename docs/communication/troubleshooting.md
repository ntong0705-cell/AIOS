# Communication Troubleshooting

## 诊断工具 (SDK v2.1+)

1. **运行 `sdk.healthCheck()`**
   - 检查 `daemonRunning` 与 `outboxWritable`。
   - 查看 `performance` 字段中的错误率。

2. **监听健康事件**
   ```ts
   sdk.onHealthEvent('component_unhealthy', (e) => console.error(e));
   ```

## 常见问题

1. `waitForCompletion` 超时
- 检查守护进程是否运行（`sdk.healthCheck()` -> `daemonRunning`）。
- 检查 `aios_bus/outbox` 是否可写。
- 增大 `timeout`，并打印 `onProgress`。

2. 收不到回执
- 确认 `mailId` 对应的 `.receipt` 是否生成。
- 检查 `notifierType` 是否为 `auto` 或与环境匹配。
- 若使用 WebSocket，检查 `websocketConnected` 状态。

3. 会话丢失
- 确认每轮都传入同一个 `sessionId`。
- 检查 `aios_bus/sessions` 的持久化权限。
