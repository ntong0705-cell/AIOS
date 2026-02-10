# DevTools Performance

## 目标

- **Direct Channel 模拟 (Simulate)**: <100ms
- **Direct Channel 渲染 (Render)**: <50ms
- **VFS 操作 (Read/Write)**: <10ms
- **会话复用率**: >90%
- **缓存命中率**: >70%

## 观测点

- `latencyMs`
- `cacheHitRate`
- `windowPressure`
- `reasoningDensity`

## 优化优先级

1. 打开 Direct Channel
2. 启用批量读取指标
3. 缩短高频调试调用路径
