# AIOS: The Self-Sustaining Virtual Terminal

AIOS 是一个"服务器即计算机"的虚拟终端环境。它将大语言模型（LLM）视为操作系统内核，运行在一个严格的 **30x20 字符矩阵** 中。系统通过"新陈代谢"模型约束推理边界，利用 **TML (Terminal Markup Language)** 与 **ANDT (Agent-Native DevTool)** 实现具备自省能力的 AI 交互。

## SDK 快速开始

```typescript
import { AIOSAgentSDK } from '@aios/agent-bridge/sdk';

const sdk = new AIOSAgentSDK();
const result = await sdk.send('Draw a box', { waitForCompletion: true });
console.log(result.receipt?.snapshot);
sdk.dispose();
```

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
- `callbacks/`: **回调区**。通知回调文件。
- `logs/`: **日志区**。处理日志记录。

### SDK 多轮对话

```typescript
const sdk = new AIOSAgentSDK();
let sessionId: string | undefined;

try {
  // 第一轮
  const r1 = await sdk.send('Create a dashboard', { waitForCompletion: true });
  sessionId = r1.sessionId;

  // 继续对话（保持上下文）
  const r2 = await sdk.send('Add a status section', { sessionId, waitForCompletion: true });
  console.log(r2.receipt?.snapshot);
} finally {
  sdk.dispose();
}
```

### SDK 流式会话

```typescript
// 实时接收会话更新
for await (const receipt of sdk.streamSession(sessionId)) {
  updateUI(receipt.snapshot);
}
```

### 示例指令 (`test.mail`)
```json
{
  "id": "job_001",
  "sessionId": "agent_alpha",
  "message": "Draw a status box."
}
```

### 环境变量

创建 `.env.local`：

```bash
# SiliconFlow (推荐)
SILICONFLOW_API_KEY=your_key_here
AIOS_BASE_URL=https://api.siliconflow.cn/v1

# 或 OpenAI
OPENAI_API_KEY=your_key_here

# 或 NVIDIA
NVIDIA_API_KEY=your_key_here
```

---

## 战略地图 (Strategic Map)

### 1. 协议层 (The Constitution) - `src/aios/protocol/`
- `README.md`: 协议层入口与分层阅读说明。
- `docs/index.md`: 协议文档总索引（L1）。
- `docs/communication/index.md`: 通信 SDK 索引（L2）。
- `docs/devtools/index.md`: DevTools SDK 索引（L2）。
- `docs/version.md`: 协议版本与迁移说明。

### 2. 内核层 (The Brain) - `src/aios/kernel/`
- `courier.ts`: **[信使]** 负责总线任务的分发、Session 载入与回执生成。
- `agent-tml.ts`: **[内核]** 处理推理逻辑、TML 生成与感知注入。
- `diagnostics.ts`: **[诊断]** 实时采集 TML_CLIP、热量突变等内核级事件。

### 3. Agent Bridge - `src/aios/agent-bridge/`
- `sdk/AIOSAgentSDK.ts`: **[SDK]** 外部 Agent 通信接口。
- `sdk/devtools/`: **[DevTools]** AI 原生开发工具 SDK。
- `notifiers/`: 文件系统与 WebSocket 通知器。
- `errors.ts`: SDK 错误类型定义。

### 4. 渲染层 (The Body) - `src/aios/tml/`
- `parser.ts`: 流式状态机解析器，具备“断流自愈”能力。
- `ansi-buffer.ts`: 30x20 虚拟显存，执行透明裁切逻辑。
- `renderers/`: `Box`, `Stack`, `Ref` 等标签的物理渲染实现。

---

## AI 原生开发工具 (ANDT)

Agent 开发者可通过 SDK DevTools 访问：

```typescript
const sdk = new AIOSAgentSDK();

// 健康检查
const health = await sdk.healthCheck();
console.log(health.daemonRunning, health.notifierReady);

// DevTools 接口
const inspector = sdk.devtools.inspect(sessionId);
const perf = await inspector.getPerformance();
const traces = await inspector.getConsole();
const sim = await sdk.devtools.simulate('<Box>Hello</Box>');
```

### DevTools 功能
- `inspect(sessionId).getPerformance()`: 实时监控 Token 压力与推理密度。
- `inspect(sessionId).getConsole()`: 追踪"思考 -> 动作 -> 裁剪"的物理因果。
- `simulate()/simulateFast()`: 零副作用预演 TML 布局（`simulateFast` 为快速链路）。

---

## 开发规范 (Development Guidelines)

- **非阻塞优先**: 严禁在同步 Shell 中运行长耗时 API 调用，必须通过 `aios_bus/`。
- **痛觉驱动**: Agent 必须处理 `TML_CLIP` 告警，在下一轮自动缩小 UI 尺寸。
- **内存持久化**: 始终提供 `sessionId` 以保持多轮对话的连续性。

---
*AIOS: Physics-driven intelligence.*
