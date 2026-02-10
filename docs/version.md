# AIOS Protocol Version History

## Current Version: 2.1.0 (Refactored SDK)

- Status: Active
- Focus: 结构化通信、Direct Channel 快速路径、全链路监控

### 核心变化

1. **架构重构**: SDK 从 `features/agent-bridge` 迁移至 `services/bridge/sdk`，统一管理。
2. **Direct Channel 优先**: 默认启用 WebSocket 快速路径，大幅降低调试延迟。
3. **健康度闭环**: 新增 `HealthMonitor` 系统，支持 10+ 项实时指标与响应式事件。
4. **结构化回执**: `parseReceipt` 支持自动识别并解析结构化 JSON 数据。

---

## Version: 2.0.0 (TML-Based)

- Status: Stable
- Focus: 声明式 TML、30x20 物理约束、感知闭环

### 核心变化

VDOM (1.0) -> TML (2.0)

- `IUIState` -> `ITMLState` (VDOM 相关接口标记为 @deprecated)
- `root: IVirtualNode` -> `content: string`
- 新增 `snapshot`（感知回路）
- 新增 `metadata.visualHeat`（代谢负载）

## 迁移映射

- `type: 'box'` -> `<Box>...</Box>`
- `type: 'text'` -> `<Text>...</Text>` 或文本节点
- `type: 'list'` -> `<List>...</List>`
- `type: 'input'` -> `<Input />`
- `props: { color }` -> `<Color fg="...">`
- `props: { bold }` -> `<Effect type="bold">`

## Breaking Changes (2.0)

- 移除 `IVirtualNode` 层级（推荐 TML）
- 移除 `IUIState`
- `ITMLState` 强制 `type: 'tml'`
- 回执与上下文链路依赖 `snapshot`

## 参考

- `../README.md`
- `../core.ts`
- `../tml.ts`
- `../constants.ts`
