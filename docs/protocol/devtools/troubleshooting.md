# DevTools Troubleshooting

## 常见问题

1. `simulateFast` 不可用
- 确认已调用 `initializeDirectChannel(url?)`。
- 检查端口与服务占用。

2. 指标为空
- 检查 `sessionId` 是否有效。
- 确认目标会话已产生执行轨迹。

3. 延迟异常
- 先看是否走到 legacy `simulate()`。
- 查看健康事件与缓存命中率。
