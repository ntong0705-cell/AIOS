# AIOS Protocol Version History

## Current Version: 2.0.0 (TML-Based)

- Status: Active
- Focus: 声明式 TML、30x20 物理约束、感知闭环

## 核心变化

VDOM (1.0) -> TML (2.0)

- `IUIState` -> `ITMLState`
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

## Breaking Changes

- 移除 `IVirtualNode` 层级
- 移除 `IUIState`
- `ITMLState` 强制 `type: 'tml'`
- 回执与上下文链路依赖 `snapshot`

## 参考

- `../README.md`
- `../core.ts`
- `../tml.ts`
- `../constants.ts`
