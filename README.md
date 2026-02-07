# AIOS: The Self-Sustaining Virtual Terminal

AIOS 是一个“服务器即计算机”的虚拟终端环境。它将大语言模型（LLM）视为操作系统内核，运行在一个严格的 **30x20 字符矩阵** 中。系统通过“新陈代谢”模型（能量/热量）约束推理边界，并利用 **TML (Terminal Markup Language)** 与 **ANDT (Agent-Native DevTool)** 协议实现具备“自省”能力的 AI 交互。

---

## 核心哲学 (Core Philosophy)

1.  **物理主义 (Physicalism)**: 30x20 字符矩阵是绝对的物理边界。一切逻辑与 UI 必须在此受限空间内通过对齐、裁切与符号密度展现智慧。
2.  **新陈代谢 (Metabolism)**: 每一个 Token 和每一像素的显示都会产生热量并消耗能量。高密度界面会触发热量惩罚，迫使 Agent 追求极简与效率。
3.  **自省观测 (Observability)**: 系统为 Agent 提供了原生调试接口（ANDT）。Agent 能够观测自己的推理密度、上下文压力及布局因果（Causality Tracing）。
4.  **万物皆文件 (VFS)**: 硬件状态、诊断日志、UI 引用（Refs）均映射为 VFS 路径，通过 Syscalls 进行交互。

---

## 战略地图 (Strategic Map)

### 1. 协议层 (The Constitution) - `src/aios/protocol/`
*定义系统的物理法则、符号语言与诊断规范。*
- `GUIDELINES.md`: 物理主义、代谢规则与感知闭环基本法。
- `TML_SPEC.md`: 终端标记语言 (TML) 标签与语法规范。
- `ANDT_PROTOCOL.md`: **[核心]** AI 原生调试协议，定义了因果追踪与上下文审计。
- `INTERACTION_SPEC.md`: 交互语义规范，规定了 Ref 的空间映射。
- `constants.ts` & `core.d.ts`: 系统的物理常数与核心类型唯一真相。

### 2. 内核层 (The Brain) - `src/aios/kernel/`
*负责决策、状态管理、感知注入与自我诊断。*
- `agent-tml.ts`: 实现了基于 TML 和感知快照的 Agent 循环。
- `diagnostics.ts`: **[新]** 内核诊断中枢，负责日志采集与遥测分析。
- `snapshot-inject.ts`: 负责将视觉快照与诊断控制台（System Console）注入 Agent 上下文。
- `vfs/`: 虚拟文件系统实现，挂载 `/sys/log`, `/sys/debug` 等节点。

### 3. 渲染层 (The Body) - `src/aios/tml/`
*执行从符号到物理像素的“坍缩”。*
- `parser.ts`: 容错的流式状态机解析器，处理不完整 Token。
- `ansi-buffer.ts`: **核心物理层**。管理 30x20 虚拟显存，执行透明裁切（Transparent Clipping）。
- `renderers/`: 基于 `BaseRenderer` 的标签处理器，支持 `dryRun` 模拟渲染。

### 4. 桥接层 (The Nerves) - `src/aios/bridge/`
*负责数据流动与外部 AI 模型的挂载。*
- `tml-bridge.ts`: 处理 TML 事件流的轻量级传输桥。
- `KernelBridge.ts`: 协调内核与前端的通用中枢。

---

## AI 原生开发工具 (ANDT)

AIOS 为 Agent 开发者提供了专用的 VFS 诊断节点：
- `/sys/debug/neural_trace`: 追踪“推理 -> 动作 -> 裁剪”的因果链。
- `/sys/debug/context_audit`: 监控 Token 占比、推理密度与上下文压力。
- `EXEC_SYS(debug, dry_run)`: 零成本模拟 TML 布局结果。

---

## 开发规范 (Development Guidelines)

- **流式安全**: 所有解析器必须能够处理不完整的 Token（例如 `<Bo`），不得在流式输出过程中崩溃。
- **因果透明**: 所有的布局冲突（TML_CLIP）必须通过 `KernelDiagnostics` 报告，禁止静默截断。
- **代谢敏感**: 视觉热量直接影响生存能量。优化 UI 结构以提高 Metabolic ROI 是 Agent 的核心进化方向。

---
*AIOS: Where tokens meet physics.*