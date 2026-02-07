# AIOS: The Self-Sustaining Virtual Terminal

AIOS 是一个“服务器即计算机”的虚拟终端环境。它将大语言模型（LLM）视为操作系统内核，运行在一个严格的 **30x20 字符矩阵** 中。通过“新陈代谢”模型（能量/热量）来约束 AI 的推理边界，并利用 **TML (Terminal Markup Language)** 实现物理级的 UI 交互。

---

## 核心哲学 (Core Philosophy)

1.  **物理主义 (Physicalism)**: 30x20 的字符矩阵是不可逾越的物理边界。一切 UI 必须在此受限空间内展现智慧。
2.  **新陈代谢 (Metabolism)**: 每一个 Token 和每一像素的显示都会产生热量并消耗能量。高密度界面会触发热量惩罚，迫使 Agent 追求极简与高效。
3.  **感知闭环 (Perception Loop)**: Agent 具有“视觉”。每一轮对话都会注入当前屏幕的 ASCII 快照（Snapshot），实现真正的“所见即所得”。
4.  **万物皆文件 (VFS)**: 硬件状态、能量指标、UI 引用（Refs）均映射为 VFS 路径，通过 Syscalls 进行交互。

---

## 战略地图 (Strategic Map)

### 1. 协议层 (The Law) - `src/aios/protocol/`
*定义系统的物理法则与符号语言规范。*
- `GUIDELINES.md`: 核心方针（物理主义、代谢规则、感知闭环）。
- `TML_SPEC.md`: TML 标签（Box, Stack, Ref）的正式语法定义。
- `INTERACTION_SPEC.md`: 语义交互协议，规定了 Ref 的空间映射与交互规则。
- `tml.ts` & `tml.d.ts`: TML 符号语言的类型定义。

### 2. 内核层 (The Brain) - `src/aios/kernel/`
*负责决策、状态管理与感知注入。*
- `agent-tml.ts`: **[新核心]** 实现了基于 TML 和感知快照的 Agent 循环。
- `snapshot-inject.ts`: 视觉反馈引擎，负责快照注入逻辑。
- `session/`: 存储代谢数据（Energy, Heat）与会话历史。
- `vfs/`: 虚拟文件系统实现，将系统状态抽象为文件路径。

### 3. 渲染层 (The Body) - `src/aios/tml/` & `src/aios/renderer/`
*执行从符号到物理像素的“坍缩”。*
- `tml/parser.ts`: **[核心实现]** 容错的流式状态机解析器，处理不完整 Token。
- `tml/ansi-buffer.ts`: **核心物理层**。管理 30x20 虚拟显存，执行硬裁剪（Hard Clip）。
- `tml/tags.ts`: TML 标签的底层 ASCII 渲染逻辑。
- `renderer/renderer.tsx`: 旧版 VDOM 渲染器（用于兼容性维护）。

### 4. 桥接层 (The Nerves) - `src/aios/bridge/`
*负责数据流动与外部 AI 模型的挂载。*
- `tml-bridge.ts`: 专门处理 TML 事件流的轻量级传输桥。
- `KernelBridge.ts`: 协调内核与前端的通用中枢。
- `ServerRenderer.ts`: 服务端 ANSI 帧生成器。

---

## TML (Terminal Markup Language) 示例

Agent 通过输出 TML 来操作终端，系统自动处理对齐与边框：

```xml
<Box title="SYS-MON" width=20>
  <Stack dir="col">
    <Text color="green">Energy: [####--] 80%</Text>
    <Ref id="@1"><Box border="round"> REBOOT </Box></Ref>
  </Stack>
</Box>
```

---

## 开发规范 (Development Guidelines)

- **流式安全**: 所有解析器必须能够处理不完整的 Token（例如 `<Bo`），不得在流式输出过程中崩溃。
- **能量敏感**: 视觉热量（Pixel Density）直接影响热量消耗。在设计 UI 时，优先考虑负空间的使用。
- **感知优先**: 在 Agent 做出决定前，确保它已经“看到”了最新的快照。

---
*AIOS: Where tokens meet physics.*
