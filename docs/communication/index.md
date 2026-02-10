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
- **Auto 通知器**: 优先使用 WebSocket 低延迟通知，自动回退至 `filesystem` 轮询。
- **结构化回执**: 推荐使用 `sdk.parseReceipt()` 以兼容旧版 Markdown 与新版 JSON 数据格式。
- **健康监控**: SDK 实时自检（`healthCheck`），支持针对延迟或错误的响应式处理。
