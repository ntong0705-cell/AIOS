# DevTools Performance

## 目标

- Fast 路径应明显优于 legacy 路径。
- 高并发下优先保障稳定性与可观测性，再优化峰值延迟。
- 会话复用与缓存命中率应持续可观测并逐步优化。

## 观测点

- `latencyMs`
- `cacheHitRate`
- `windowPressure`
- `reasoningDensity`

## 优化优先级

1. 打开 Direct Channel
2. 启用批量读取指标
3. 缩短高频调试调用路径
