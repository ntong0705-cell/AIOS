# Communication Troubleshooting

## 常见问题

1. `waitForCompletion` 超时
- 检查守护进程是否运行。
- 检查 `aios_bus/outbox` 是否可写。
- 增大 `timeout`，并打印 `onProgress`。

2. 收不到回执
- 确认 `mailId` 对应的 `.receipt` 是否生成。
- 检查 `notifierType` 与环境是否匹配。

3. 会话丢失
- 确认每轮都传入同一个 `sessionId`。
- 检查 `aios_bus/sessions` 的持久化权限。
