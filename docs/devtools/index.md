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
- **Direct Channel**: 自动连接的快速路径（<100ms），支持 `simulateFast`、`renderFast` 与 `vfsExec`。Daemon 自动广播端口，SDK 自动发现。
- **批量指标**: 优先使用 `getAllMetrics()` 减少往返开销并利用内部缓存。
- **VFS 访问**: 支持直接读写 AIOS 虚拟文件系统进行底层调试。
