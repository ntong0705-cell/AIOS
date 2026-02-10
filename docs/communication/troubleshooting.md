# Communication Troubleshooting

## 诊断工具 (SDK v2.1+)

1. **检查心跳文件**
   ```bash
   cat aios_bus/.daemon.heartbeat
   ```
   - 正常应包含 `{"pid":...,"timestamp":...}`，timestamp 距当前时间不超过 15 秒。
   - 如果文件不存在或过期，SDK 会在下次 `send()` 时自动重启守护进程。

2. **运行 `sdk.healthCheck()`**
   - 检查 `daemonRunning` 与 `outboxWritable`。
   - 查看 `performance` 字段中的错误率。

3. **监听健康事件**
   ```ts
   sdk.onHealthEvent('component_unhealthy', (e) => console.error(e));
   ```

## 常见问题

1. `waitForCompletion` 超时
- 守护进程通常会被 SDK 自动启动。如果仍超时，检查心跳文件是否在更新。
- 检查 `aios_bus/outbox` 是否可写。
- 增大 `timeout`，并打印 `onProgress`。

2. 收不到回执
- 确认 `mailId` 对应的 `.receipt` 是否生成。
- 检查 `notifierType` 是否为 `auto` 或与环境匹配。
- 若使用 WebSocket，检查 `websocketConnected` 状态。

3. 会话丢失
- 确认每轮都传入同一个 `sessionId`。
- 检查 `aios_bus/sessions` 的持久化权限。

4. 进程不退出（挂起）
- 确保调用了 `await sdk.dispose()` 而不是 `sdk.dispose()`。
- CLI 脚本建议在 `main().then(() => process.exit(0))` 显式退出。
