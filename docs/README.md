# AIOS Protocol

协议层负责定义 AIOS 的终端表达、约束与调试观测接口。

## 分层阅读（Progressive Disclosure）

1. 先读 `docs/index.md`（L1 总览）
2. 再按任务进入 L2：`docs/communication/index.md` 或 `docs/devtools/index.md`
3. 需要细节时再进入对应 L3 专题文档

## 代码入口

- `core.ts`: 协议核心类型与会话基础结构
- `tml.ts`: Terminal Markup Language 类型与结构
- `constants.ts`: 协议常量与边界值
- `index.ts`: 协议层导出入口

## 文档入口

- `docs/index.md`: 协议文档总索引
- `docs/version.md`: 协议版本与迁移说明
- `docs/communication/index.md`: 通信 SDK 文档索引
- `docs/devtools/index.md`: DevTools SDK 文档索引
