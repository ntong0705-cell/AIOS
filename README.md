# AIOS: The Self-Sustaining Virtual Terminal

AIOS 是一个“服务器即计算机”的虚拟终端环境。它将大语言模型（LLM）视为操作系统内核，运行在一个严格的 **30x20 字符矩阵** 中。系统通过“新陈代谢”模型约束推理边界，利用 **TML (Terminal Markup Language)** 与 **ANDT (Agent-Native DevTool)** 实现具备自省能力的 AI 交互。

---

## 核心哲学 (Core Philosophy)

1.  **物理主义 (Physicalism)**: 30x20 矩阵是绝对边界。内容超出即被硬裁剪，一切智慧必须在受限空间内展现。
2.  **新陈代谢 (Metabolism)**: Token 与像素密度均产生热量。Agent 必须追求极简以维持生存能量。
3.  **异步通讯 (Async Bus)**: 采用信箱模式打破“维度墙”，通过非阻塞文件总线实现 Agent 间的大规模协作。
4.  **感知闭环 (Perception Loop)**: Agent 具有“痛觉”与“视觉”。每一轮都会注入 30x20 ASCII 快照与诊断告警。

---

## 异步总线交互 (AIOS Bus)

为了防止 CLI 环境下的进程挂起，AIOS 强制使用异步信箱模式：

### 目录结构：`aios_bus/`
- `inbox/`: **投递区**。放入 `.mail` (JSON) 文件触发任务。
- `outbox/`: **回执区**。任务完成后自动生成 `.receipt` (JSON) 文件。
- `sessions/`: **记忆区**。持久化存储多轮对话的上下文。

### 示例指令 (`test.mail`)
```json
{
  "id": "job_001",
  "sessionId": "agent_alpha",
  "message": "Draw a status box."
}
```

---

## 战略地图 (Strategic Map)

### 1. 协议层 (The Constitution) - `src/aios/protocol/`
- `COMMUNICATION_PROTOCOL.md`: **[核心]** 异步总线通讯规范。
- `ANDT_PROTOCOL.md`: AI 原生调试协议（因果追踪、上下文审计）。
- `TML_SPEC.md`: 终端标记语言语法规范。
- `VALIDATION_SPEC.md`: MVP 核心功能验证标准。

### 2. 内核层 (The Brain) - `src/aios/kernel/`
- `courier.ts`: **[信使]** 负责总线任务的分发、Session 载入与回执生成。
- `agent-tml.ts`: **[内核]** 处理推理逻辑、TML 生成与感知注入。
- `diagnostics.ts`: **[诊断]** 实时采集 TML_CLIP、热量突变等内核级事件。

### 3. 渲染层 (The Body) - `src/aios/tml/`
- `parser.ts`: 流式状态机解析器，具备“断流自愈”能力。
- `ansi-buffer.ts`: 30x20 虚拟显存，执行透明裁切逻辑。
- `renderers/`: `Box`, `Stack`, `Ref` 等标签的物理渲染实现。

---

## AI 原生开发工具 (ANDT)

Agent 开发者可通过 VFS 或总线回执访问：
- `/sys/debug/neural_trace`: 追踪“思考 -> 动作 -> 裁剪”的物理因果。
- `/sys/debug/context_audit`: 实时监控 Token 压力与推理密度。
- `EXEC_SYS(debug, dry_run)`: 零能量成本预演 TML 布局。

---

## 开发规范 (Development Guidelines)

- **非阻塞优先**: 严禁在同步 Shell 中运行长耗时 API 调用，必须通过 `aios_bus/`。
- **痛觉驱动**: Agent 必须处理 `TML_CLIP` 告警，在下一轮自动缩小 UI 尺寸。
- **内存持久化**: 始终提供 `sessionId` 以保持多轮对话的连续性。

---
*AIOS: Physics-driven intelligence.*
