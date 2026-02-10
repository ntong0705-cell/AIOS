# DevTools Troubleshooting

## 常见问题

1. `simulateFast` 不可用
- 确认已调用 `initializeDirectChannel(url?)`。
- 检查 `sdk.devtools.isDirectChannelConnected()`。
- 检查端口与服务占用（默认 8081）。

2. 指标为空
- 检查 `sessionId` 是否有效。
- 确认目标会话已产生执行轨迹。
- 尝试调用 `invalidateCache(sessionId)` 强制刷新。

3. 延迟异常
- 运行 `sdk.devtools.getDirectChannelStats()` 查看服务端延迟。
- 先看是否走到 legacy `simulate()`。
- 查看 `sdk.devtools.getCacheStats()` 确认命中率。
