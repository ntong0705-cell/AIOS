# Communication SDK Docs

## 先读什么

1. 新接入: `quickstart.md`
2. 查参数: `api.md`
3. 本地调试: `cli.md`
4. 通知方案: `notifiers.md`
5. 问题排查: `troubleshooting.md`
6. 生产规范: `best-practices.md`

## 核心结论

- AIOS 使用异步 Mail/Receipt 总线。
- `filesystem` 通知器可靠，但任务执行仍依赖守护进程处理 `inbox` 并生成 `outbox` 回执。
- 推荐显式设置 `sessionId` 保持多轮上下文。
