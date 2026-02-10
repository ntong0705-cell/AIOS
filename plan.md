# AIOS 四层架构重构方案

## Context

当前项目按**技术模块**组织（kernel/protocol/tml/agent-bridge/bridge），定位代码需要先理解技术架构。四层架构的目标是让定位复杂度从 O(N) 降到 O(logN)，按**业务意图**而非技术实现组织代码。

主要问题：
- `components/ai-elements/` 平铺 48 个文件，违反宽度控制 (7±2)
- Schema/Types 分散在 6+ 个文件中，无真理单点
- 缺少 `features/` 意图层，无法按业务域快速定位
- `Receipt` 类型在 `protocol/core.ts` 和 `kernel/courier.ts` 中重复定义

## 当前仓库基线（用于执行对齐）

- 当前仍无 `src/schemas/`、`src/features/`、`src/services/`，本计划用于从零创建。
- UI 集成目录当前为 `src/aios/bridge/`（不是 `src/aios/ui-bridge/`）。
- 诊断文件当前为 `src/aios/kernel/diagnostics.ts`（不是 `src/aios/diagnostics.ts`）。
- 协议文档已完成分层，位于 `src/aios/protocol/docs/`（含 `communication/`、`devtools/`）。
- 组件文件名是 `src/components/TerminalScreen.tsx`（注意大小写）。

## 目标结构

```
src/
├── schemas/                    # L2 模块层 - 真理单点 (所有类型定义)
│   ├── core.ts                 # ISession, SystemMode, IAgentAction, ITraceContext
│   ├── receipt.ts              # Receipt (统一 StructuredReceipt + Receipt)
│   ├── message.ts              # BaseMessage, TMLMessage, Message union
│   ├── agent.ts                # AgentConfig, AgentInput, AgentOutput, ToolDefinition
│   ├── session.ts              # SessionOptions, ISessionStore, ITMLSession
│   ├── tml.ts                  # ITMLState, TMLTag, ANSIFrame, TMLMessage protocol
│   ├── metabolism.ts           # IMetabolicImpact, IVisualHeat, MetabolismConfig
│   ├── diagnostics.ts          # SystemLogEvent, TelemetryMetrics
│   ├── streaming.ts            # StreamEvent, StreamFrame types
│   ├── vfs.ts                  # VFSNode, VFSRequest, VFSResponse
│   ├── bridge.ts               # BridgeConfig, SendOptions, NotificationEvent
│   ├── render.ts               # RenderResult, DryRunReport
│   ├── constants.ts            # TERMINAL, METABOLISM, TML_TAGS, ANSI_COLORS
│   ├── validation/             # Zod schemas
│   │   ├── session.ts          # SystemModeSchema, MetabolismSchema
│   │   ├── tml.ts              # TMLStateSchema (替代废弃的 VDOM schemas)
│   │   ├── direct-channel.ts   # DirectChannelRequestSchema
│   │   └── index.ts
│   └── index.ts                # 收敛导出
│
├── features/                   # L1 意图层 - 业务域入口
│   ├── terminal/               # AIOS 终端交互
│   │   ├── api/
│   │   │   └── route.ts        # POST /api/aios/chat
│   │   └── index.ts
│   ├── chat/                   # AI 对话 (Metabolism 模式)
│   │   ├── api/
│   │   │   └── route.ts        # POST /api/chat
│   │   └── index.ts
│   └── agent-bridge/           # 外部 Agent 通信
│       └── index.ts
│
├── services/                   # L3 链路层 - 业务流程逻辑
│   ├── kernel/                 # 核心处理引擎
│   │   ├── agent.ts
│   │   ├── agent-tml.ts
│   │   ├── courier.ts
│   │   ├── context-audit.ts
│   │   ├── snapshot-inject.ts
│   │   ├── errors.ts
│   │   ├── prompts/
│   │   │   └── tml-system.ts
│   │   ├── __tests__/
│   │   └── index.ts
│   ├── session/                # 会话管理
│   │   ├── factory.ts
│   │   ├── manager.ts
│   │   ├── mutations.ts
│   │   ├── metabolism.ts
│   │   ├── visual-heat.ts
│   │   ├── formatters.ts
│   │   └── __tests__/
│   ├── stores/                 # 持久化
│   │   ├── base.ts
│   │   ├── memory.ts
│   │   ├── file.ts
│   │   ├── drizzle.ts
│   │   └── index.ts
│   ├── tools/                  # 工具执行
│   │   ├── action-builders.ts
│   │   ├── executors.ts
│   │   ├── registry.ts
│   │   └── index.ts
│   ├── vfs/                    # 虚拟文件系统
│   │   ├── dispatcher.ts
│   │   ├── path-utils.ts
│   │   ├── validators.ts
│   │   └── index.ts
│   ├── tml/                    # TML 渲染引擎
│   │   ├── parser.ts
│   │   ├── pipeline.ts
│   │   ├── ansi-buffer.ts
│   │   ├── tags.ts
│   │   ├── base-renderer.ts
│   │   ├── color-utils.ts
│   │   ├── style-renderers.ts
│   │   ├── ref-registry.ts
│   │   ├── simulation-buffer.ts
│   │   ├── style-tracker.ts
│   │   ├── __tests__/
│   │   └── index.ts
│   ├── bridge/                 # Agent 通信桥接
│   │   ├── enhanced-courier.ts
│   │   ├── notifiers/
│   │   ├── cache/
│   │   ├── health/
│   │   ├── sdk/
│   │   ├── session/
│   │   ├── channel/
│   │   ├── __tests__/
│   │   └── index.ts
│   ├── ui-bridge/              # UI 集成层
│   │   ├── KernelBridge.ts
│   │   ├── ServerRenderer.ts
│   │   ├── tml-bridge.ts
│   │   ├── frames.ts
│   │   ├── ansi.ts
│   │   ├── config.ts
│   │   └── index.ts
│   └── diagnostics.ts
│
├── components/                 # L4 内容层 - 按功能域分组
│   ├── ui/                     # shadcn/ui 基础组件 (不变)
│   ├── chat/                   # 聊天/消息 (9)
│   │   ├── message.tsx
│   │   ├── conversation.tsx
│   │   ├── prompt-input.tsx
│   │   ├── suggestion.tsx
│   │   ├── inline-citation.tsx
│   │   ├── sources.tsx
│   │   ├── transcription.tsx
│   │   ├── stack-trace.tsx
│   │   ├── confirmation.tsx
│   │   └── index.ts
│   ├── agent/                  # Agent/工作流 (6)
│   │   ├── agent.tsx
│   │   ├── plan.tsx
│   │   ├── task.tsx
│   │   ├── checkpoint.tsx
│   │   ├── queue.tsx
│   │   ├── connection.tsx
│   │   └── index.ts
│   ├── code/                   # 代码/开发 (5)
│   │   ├── code-block.tsx
│   │   ├── snippet.tsx
│   │   ├── tool.tsx
│   │   ├── sandbox.tsx
│   │   ├── test-results.tsx
│   │   └── index.ts
│   ├── media/                  # 媒体/展示 (7)
│   │   ├── image.tsx
│   │   ├── canvas.tsx
│   │   ├── node.tsx
│   │   ├── edge.tsx
│   │   ├── web-preview.tsx
│   │   ├── audio-player.tsx
│   │   ├── artifact.tsx
│   │   └── index.ts
│   ├── input/                  # 输入/选择 (7)
│   │   ├── model-selector.tsx
│   │   ├── voice-selector.tsx
│   │   ├── speech-input.tsx
│   │   ├── mic-selector.tsx
│   │   ├── controls.tsx
│   │   ├── toolbar.tsx
│   │   ├── attachments.tsx
│   │   └── index.ts
│   ├── ai-processing/          # AI 处理 (5)
│   │   ├── reasoning.tsx
│   │   ├── chain-of-thought.tsx
│   │   ├── context.tsx
│   │   ├── schema-display.tsx
│   │   ├── panel.tsx
│   │   └── index.ts
│   ├── data/                   # 数据/元信息 (3)
│   │   ├── persona.tsx
│   │   ├── package-info.tsx
│   │   ├── environment-variables.tsx
│   │   └── index.ts
│   ├── utility/                # 工具组件 (4)
│   │   ├── shimmer.tsx
│   │   ├── file-tree.tsx
│   │   ├── open-in-chat.tsx
│   │   ├── commit.tsx
│   │   └── index.ts
│   └── terminal/               # 终端显示 (2)
│       ├── TerminalScreen.tsx
│       ├── terminal.tsx
│       └── index.ts
│
├── lib/                        # 共享工具 (不变)
├── db/                         # 数据库层 (不变)
└── app/                        # Next.js 路由 (瘦入口)
    ├── page.tsx
    ├── layout.tsx
    ├── globals.css
    ├── aios/page.tsx
    └── api/                    # API 路由保留，委托给 features/
        ├── chat/route.ts
        └── aios/chat/route.ts
```

### 依赖方向 (严格单向)

```
app/ -> features/ -> services/ -> schemas/
features/ -> components/
```

## 实施阶段

### Phase 0: 创建 schemas/ 真理单点

**目标**: 建立统一的类型定义层，消除重复

**关键文件变更**:

1. 创建 `src/schemas/core.ts` — 从 `src/aios/protocol/core.ts` 提取:
   - `ISession`, `SystemMode`, `IAgentAction`, `IRenderer`, `ITraceContext`
   - `SystemLogEvent`, `TelemetryMetrics`, `SystemLogSnapshot`
   - `DryRunReport`, `isStructuredReceipt()`
   - 废弃的 VDOM 类型 (`IVirtualNode`, `IUIState` 等) 保留但标注 `@deprecated`

2. 创建 `src/schemas/receipt.ts` — **统一 Receipt**:
   ```typescript
   // 合并 protocol/core.ts 的 StructuredReceipt 和 kernel/courier.ts 的 Receipt
   export interface Receipt {
     mailId: string;
     sessionId: string;
     success: boolean;
     data?: any;
     content?: string;  // @deprecated
     snapshot?: string;
     error?: string;
     status?: 'processing' | 'completed' | 'failed';
     timestamp: number;
   }
   export type StructuredReceipt = Receipt; // 向后兼容别名
   ```

3. 创建 `src/schemas/message.ts` — **统一 Message**:
   - 从 `kernel/types.ts` 提取: `BaseMessage`, `UserMessage`, `AssistantMessage`, `ToolMessage`, `SystemMessage`, `Message`
   - 从 `protocol/tml.ts` 提取: `TMLMessage`
   - 定义 `LLMMessage = Pick<BaseMessage, 'role' | 'content'>`

4. 创建 `src/schemas/agent.ts` — 从 `kernel/types.ts` 提取:
   - `AgentConfig`, `ReActState`, `AgentInput`, `AgentOutput`
   - `ToolDefinition`, `ToolResult`, `ToolCall`

5. 创建其余 schemas 文件 (constants, tml, metabolism, etc.)

6. **在原位置添加 re-export shim**:
   ```typescript
   // src/aios/protocol/core.ts (顶部添加)
   // @deprecated Import from @/schemas/core instead
   export { ISession, SystemMode, ... } from '../../schemas/core';
   ```

**验证**: `tsc --noEmit` + `npm run build` + 全量测试

### Phase 1: 组件功能域分组

**目标**: 将 48 个 ai-elements 按域分到子目录

**操作**:

1. 创建 `src/components/chat/`、`agent/`、`code/`、`media/`、`input/`、`ai-processing/`、`data/`、`utility/`、`terminal/` 共 9 个子目录

2. 移动文件 (每个域的映射见目标结构)

3. 每个子目录创建空 `index.ts` (保持 tree-shaking)

4. 更新所有消费端导入路径:
   - `@/components/ai-elements/message` → `@/components/chat/message`
   - `@/components/ai-elements/agent` → `@/components/agent/agent`
   - 等等...

5. 移动 `src/components/TerminalScreen.tsx` → `src/components/terminal/TerminalScreen.tsx`

6. 在 `src/components/ai-elements/` 保留 re-export shim（临时）

**主要消费端** (需更新导入):
- `src/app/aios/page.tsx`
- `src/app/page.tsx`
- 组件间的相互引用

**验证**: `npm run build` + 检查页面渲染正常

### Phase 2: 提取 services/ 层

**目标**: 将业务逻辑从 `aios/` 移到 `services/`

**操作** (按依赖顺序):

1. **移动 TML 引擎**: `src/aios/tml/*` → `src/services/tml/*`
   - 更新内部导入 (从 `../protocol/` 改为 `@/schemas/`)

2. **移动 Session 管理**: `src/aios/kernel/session/*` → `src/services/session/*`

3. **移动 Stores**: `src/aios/kernel/stores/*` → `src/services/stores/*`

4. **移动 Tools**: `src/aios/kernel/tools/*` → `src/services/tools/*`

5. **移动 VFS**: `src/aios/kernel/vfs/*` → `src/services/vfs/*`

6. **移动 Prompts**: `src/aios/prompts/*` → `src/services/kernel/prompts/*`

7. **移动 Kernel 核心**: `src/aios/kernel/agent.ts`, `agent-tml.ts`, `courier.ts`, `context-audit.ts`, `snapshot-inject.ts`, `errors.ts`, `diagnostics.ts` → `src/services/kernel/*`

8. **移动 Agent Bridge**: `src/aios/agent-bridge/*` → `src/services/bridge/*`

9. **移动 UI Bridge**: `src/aios/bridge/*` → `src/services/ui-bridge/*`

10. 移除已迁到 `src/services/kernel/` 的诊断旧引用（如有）

11. 在 `src/aios/` 各原位置添加 re-export shim

**关键依赖链** (必须按顺序):
```
schemas/ → services/tml → services/session → services/kernel → services/bridge → services/ui-bridge
```

**验证**: 每移一个模块就跑 `tsc --noEmit` + 相关测试

### Phase 3: 创建 features/ 意图层

**目标**: 为每个业务域建立入口 facade

**操作**:

1. 创建 `src/features/terminal/`:
   - 将 `src/app/api/aios/chat/route.ts` 的核心逻辑提取为 `src/features/terminal/api/route.ts`
   - API route 引用: `@/services/ui-bridge` (KernelBridge), `@/services/stores/file`, `@/schemas/core`

2. 创建 `src/features/chat/`:
   - 将 `src/app/api/chat/route.ts` 的核心逻辑提取为 `src/features/chat/api/route.ts`
   - API route 引用: `@/services/session/metabolism`, `@/services/session/factory`, `@/services/stores/*`

3. 创建 `src/features/agent-bridge/`:
   - SDK 入口 facade，组合 `@/services/bridge/sdk` 和 `@/services/bridge/channel`

4. 更新 `src/app/api/` 路由为瘦代理:
   ```typescript
   // src/app/api/aios/chat/route.ts
   export { POST, GET, OPTIONS } from '@/features/terminal/api/route';
   ```

**验证**: `npm run dev` + 手动测试 API 端点

### Phase 4: 清理

**目标**: 移除所有过渡 shim，删除 `aios/` 目录

**操作**:

1. 删除 `src/aios/` 目录 (所有 re-export shim)
2. 删除 `src/components/ai-elements/` 目录
3. 评估是否将 `src/aios/protocol/docs/` 移至 `docs/protocol/`（仅在全仓引用已切完时执行）
4. 若执行文档迁移，同步修复 `src/aios/protocol/README.md`、根 `README.md` 与相对链接
5. 更新 `CLAUDE.md` 文档
6. 运行 `npm run knip` 清理死代码

**验证**: `npm run build` + `npm run lint` + `npm run knip` + 全量测试

## 导入路径变更对照表

| 旧路径 | 新路径 |
|---|---|
| `@/aios/protocol/core` | `@/schemas/core` |
| `@/aios/protocol/constants` | `@/schemas/constants` |
| `@/aios/protocol/tml` | `@/schemas/tml` |
| `@/aios/protocol/schema` | `@/schemas/validation/session` |
| `@/aios/kernel/types` | `@/schemas/agent` + `@/schemas/message` |
| `@/aios/kernel/courier` | `@/services/kernel/courier` |
| `@/aios/kernel/agent-tml` | `@/services/kernel/agent-tml` |
| `@/aios/kernel/session/*` | `@/services/session/*` |
| `@/aios/kernel/stores/*` | `@/services/stores/*` |
| `@/aios/kernel/tools/*` | `@/services/tools/*` |
| `@/aios/kernel/vfs/*` | `@/services/vfs/*` |
| `@/aios/tml/*` | `@/services/tml/*` |
| `@/aios/agent-bridge/*` | `@/services/bridge/*` |
| `@/aios/bridge/*` | `@/services/ui-bridge/*` |
| `@/aios/kernel/diagnostics` | `@/services/kernel/diagnostics` |
| `@/components/ai-elements/message` | `@/components/chat/message` |
| `@/components/ai-elements/agent` | `@/components/agent/agent` |
| `@/components/ai-elements/code-block` | `@/components/code/code-block` |
| `@/components/TerminalScreen` | `@/components/terminal/TerminalScreen` |

## 风险控制

- **每个 Phase 独立 PR**，可单独回滚
- **Re-export shim** 保证迁移过程中旧路径继续工作
- **以“搬迁 + 兼容层”为主**，尽量不改业务行为；允许必要类型适配与兼容代码
- 每步验证: `tsc --noEmit` → `npm run build` → 相关测试 → `npm run knip`
- 使用 `madge --circular src/` 检查无循环依赖

## 验证方式

每个 Phase 完成后:
1. `tsc --noEmit` — 类型检查通过
2. `npm run build` — 构建成功
3. `npm run lint` — Lint 通过
4. `npm run knip` — 无意外死代码
5. 全量测试通过 (colocated + integration + performance)
6. `npm run dev` + 手动验证 `/api/aios/chat` 和 `/api/chat` 端点正常
