# DevTools SDK Docs

## 先读什么

1. 新接入: `quickstart.md`
2. 快速链路: `direct-channel.md`
3. 查接口: `api.md`
4. 使用模式: `patterns.md`
5. 性能目标: `performance.md`
6. 排障: `troubleshooting.md`

## 核心结论

- `inspect(sessionId)` 是诊断入口。
- `simulateFast()` 为推荐模拟路径（<100ms，需 direct channel）。
- `simulate()` 保留 legacy 回退路径（更慢）。
