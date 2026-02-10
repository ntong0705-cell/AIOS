# DevTools Patterns

1. 预演优先：提交前先 `simulateFast`。
2. 诊断闭环：`getConsole` 定位 `TML_CLIP`，然后修改布局再复测。
3. 压力护栏：`windowPressure > 0.8` 时自动摘要。
4. 批量指标：优先 `getAllMetrics` 以减少 round trip。
