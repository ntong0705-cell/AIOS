# AIOS

AIOS 是一个"服务器即计算机"的虚拟终端系统：将 LLM 作为内核，在严格的 **80x40 字符矩阵** 中执行推理与渲染。
系统通过 **ACUI (Agent-Centric UI)** 架构与 **PA-TML (Physical-Atomic TML)** 协议，实现意图层、虚拟层与物理层的彻底解耦。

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
AIOS_MODEL=Pro/MiniMaxAI/MiniMax-M2.1
OPENAI_API_KEY=your_api_key_here
```

*建议使用支持 Structured Outputs 的模型以获得最佳稳定性。*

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
- `npm run test`：单测模式

## 核心理念 (The Trinity)

1. **Physicalism (物理主义)**：80x40 是硬边界，系统通过 `AnsiBuffer` 进行严格的像素级裁剪与热量计算。
2. **ACUI (Agent-Centric UI)**：主 Agent 仅感知语义意图（Intent），由 `UI-Architect` 子代理负责将其降级为物理原子。
3. **Causal Perception (因果感知)**：通过 `<Slot>` 建立从物理坐标到 Agent 认知的确定性通路，确保“无观测不动作”。

## UI 架构 (v3.0 - ACUI)

系统采用 **意图-原子** 双层架构：
- **Layer 2 (Intent)**：主 Agent 描述 UI 语义（如：显示一个列表）。
- **Layer 1 (Architect)**：`UI-Architect` 根据屏幕约束与分子模板生成 PA-TML 原子代码。
- **Layer 0 (Atomic)**：仅支持三个基础原语：
  - **`<Box>`**：空间布局与边界（支持 `dir`, `align`, `gap`, `p` 等语义令牌）。
  - **`<Text>`**：信息载体与色彩表达。
  - **`<Slot>`**：交互锚点与反馈回路。

### Attention Firewall (注意力防火墙)
- **语义颜色**：主 Agent 仅使用 `c-1` (Primary) 到 `c-5` (Muted) 的语义令牌，禁止感知具体颜色值。
- **关系尺寸**：禁止感知网格细节，统一使用 `w-f` (Full), `w-h` (Hug) 等关系属性。

## 协议示例 (System Frame)

```json
{
  "thought": "用户请求查看文件列表，正在生成 UI 意图...",
  "chat": "这是您当前目录下的文件：",
  "ui": "<Box border=\"single\" p=\"p-1\" w=\"w-f\"><Text color=\"c-1\">[FILES]</Text><Box dir=\"dir-c\" gap=\"gap-1\"><Text>- src/</Text><Text>- docs/</Text></Box></Box>",
  "metadata": {
    "usage": { "prompt_tokens": 1024, "cached_tokens": 800 },
    "visualHeat": 15.4,
    "pixelDensity": 0.32
  }
}
```

## KV Cache 优化

系统通过 **Context Dehydration (上下文脱水)** 确保推理连续性：
- **稳定历史**：移除历史消息中的 `thought` 与 `snapshot` 冗余，保持 KV Cache 稳定。
- **尾部注入**：仅在当前轮次注入最新的 `Perception Snapshot`（80x40 物理快照）。

## 代码结构

- `src/services/kernel/`：内核调度、感知注入与 `UI-Architect` 中台。
- `src/services/tml/`：PA-TML 解析器、布局引擎与 ANSI 渲染管线。
- `src/features/chat/`：基于 Hook 的实时流处理与 VDOM 渲染。
- `src/schemas/`：协议常量、语义令牌与代谢算法定义。

## 文档索引

- 协议说明：`docs/README.md`
- 通信机制：`docs/communication/index.md`
- 上下文机制：`docs/communication/context.md`
- 版本演进：`docs/version.md`
