# DevTools Troubleshooting

## 常见问题

1. `simulateFast` 延迟很高（>1s）
- 检查 `sdk.devtools.isDirectChannelConnected()` — 如为 `false`，说明回退到了 legacy 通道。
- 确认 daemon 正在运行：`cat aios_bus/.daemon.heartbeat` 检查 `directChannelPort` 字段。
- 如 heartbeat 中无 `directChannelPort`，说明 daemon 版本过旧或 DirectChannelServer 启动失败，检查 daemon 日志。
- 可手动指定地址：`await sdk.devtools.initializeDirectChannel('ws://localhost:<port>')`。

2. `renderFast` / `vfsExec` 抛出 "Direct Channel not available"
- 这两个方法无 legacy 回退，必须 Direct Channel 可用。
- 确认 daemon 输出包含 `Direct Channel: port XXXX`。
- 环境变量 `AIOS_DIRECT_CHANNEL_URL` 可覆盖自动发现。

3. 指标为空
- 检查 `sessionId` 是否有效。
- 确认目标会话已产生执行轨迹。
- 尝试调用 `invalidateCache(sessionId)` 强制刷新。

4. 延迟异常
- 运行 `sdk.devtools.getDirectChannelStats()` 查看服务端延迟。
- 先看是否走到 legacy `simulate()`。
- 查看 `sdk.devtools.getCacheStats()` 确认命中率。

5. `healthCheck()` 中 `directChannel` 状态为 `unhealthy`
- SDK 尚未自动连接到 Direct Channel。
- 调用任意 `Fast` 方法或手动 `tryAutoConnect()` 后再检查。
