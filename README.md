# AIOS

AIOS 是一个“服务器即计算机”的虚拟终端系统：将 LLM 作为内核，在严格的 **30x20 字符矩阵** 中执行推理与渲染。
系统通过 TML（Terminal Markup Language）和异步消息总线（`aios_bus/`）完成 Agent 通信、会话持久化与调试观测。

## 快速开始

### 1. 环境要求

- Node.js 20+
- npm 10+

### 2. 安装依赖

```bash
npm install
```

### 3. 配置环境变量

复制 `.env.example` 到 `.env.local` 并填写你的 Key：

```bash
AIOS_BASE_URL=https://api.siliconflow.cn/v1
AIOS_MODEL=Pro/zai-org/GLM-4.7
OPENAI_API_KEY=your_api_key_here
```

也可切换到 OpenAI 官方模型（见 `.env.example` 注释）。

### 4. 启动开发服务

```bash
npm run dev
```

默认访问：`http://localhost:3000/aios`

## 常用脚本

- `npm run dev`：启动开发环境
- `npm run build`：生产构建
- `npm run start`：运行生产包
- `npm run lint`：代码检查
- `npm run test`：单测监听模式
- `npm run test:run`：一次性运行单测
- `npm run test:coverage`：生成覆盖率报告

## 核心理念

1. `Physicalism`：30x20 是硬边界，超出内容会被裁剪。
2. `Metabolism`：推理和渲染都计入“能耗”，鼓励最小表达。
3. `Async Bus`：通过文件信箱解耦调用方与内核执行。
4. `Perception Loop`：每轮回执携带快照与诊断信息，形成闭环。

## SDK 使用示例

```ts
import { AIOSAgentSDK } from '@/services/bridge/sdk/aios-agent-sdk';

const sdk = new AIOSAgentSDK();

try {
  const result = await sdk.send('Draw a box', { waitForCompletion: true });

  const { success, data } = sdk.parseReceipt(result.receipt!);
  console.log(success, data);
  console.log(result.receipt?.snapshot);
} finally {
  sdk.dispose();
}
```

多轮会话（保留上下文）：

```ts
const sdk = new AIOSAgentSDK();
let sessionId: string | undefined;

try {
  const r1 = await sdk.send('Create a dashboard', { waitForCompletion: true });
  sessionId = r1.sessionId;

  const r2 = await sdk.send('Add a status section', {
    sessionId,
    waitForCompletion: true,
  });

  console.log(r2.receipt?.snapshot);
} finally {
  sdk.dispose();
}
```

## 异步总线目录（`aios_bus/`）

- `inbox/`：投递 `.mail` 任务
- `processing/`：处理中任务
- `outbox/`：回执 `.receipt`
- `sessions/`：会话持久化
- `callbacks/`：回调通知
- `logs/`：运行日志

示例 `.mail`：

```json
{
  "id": "job_001",
  "sessionId": "agent_alpha",
  "message": "Draw a status box."
}
```

## 代码结构

- `src/app/aios/`：Web 端 AIOS 交互页面与会话 UI
- `src/services/kernel/`：内核调度、推理、诊断与工具处理
- `src/services/bridge/sdk/`：对外 SDK 与 CLI
- `src/services/tml/`：TML 解析与渲染管线
- `src/schemas/`：协议与类型定义
- `docs/`：协议与 SDK 文档

## 文档索引

- 协议入口：`docs/README.md`
- 总索引：`docs/index.md`
- 通信文档：`docs/communication/index.md`
- DevTools 文档：`docs/devtools/index.md`
- 版本与迁移：`docs/version.md`

## 开发约束

- 避免在同步 Shell 中执行长时阻塞调用，优先通过 `aios_bus/` 异步处理。
- 建议始终传入 `sessionId`，以保证多轮上下文连续性。
- 对 `TML_CLIP` 等裁剪告警进行处理，下一轮主动收缩布局。
