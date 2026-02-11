# AIOS

AIOS 是一个"服务器即计算机"的虚拟终端系统：将 LLM 作为内核，在严格的 **80x40 字符矩阵** 中执行推理与渲染。
系统通过 TML（Terminal Markup Language）和 OpenAI **结构化输出协议（Structured Outputs）** 完成 Agent 通信、会话持久化与物理仿真。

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

## 核心理念

1. **Physicalism (物理主义)**：80x40 是硬边界，超出内容会被物理裁剪。
2. **Metabolism (代谢仿真)**：推理和渲染计入“能耗（Energy）”，密度过高会导致“过热（Heat）”。
3. **Structured Streaming**：采用全 JSON 结构化流，实现 UI、对话与推理思维链的原子级同步更新。
4. **Perception Loop (感知循环)**：每轮回执携带物理快照（Snapshot），AI “看到”什么才能“操作”什么。

## UI 架构 (v2.0)

系统采用 **38/62 非对称极简布局**：
- **左侧 (Buffer Matrix)**：PowerShell Light 风格的高级物理缓冲区，实时渲染 ANSI/TML 内容。
- **右侧 (Neural Trace)**：极简文字流历史，支持实时观测推理过程（Reasoning）与 Token 使用情况（Usage）。
- **命令行 (Prompt)**：纯文本式 `$ system_input_required_` 交互，彻底去“对话框”化。

## 协议示例 (System Frame)

每一帧流式输出都遵循严格的 Schema：

```json
{
  "thought": "正在检索 VFS...",
  "chat": "已为您找到以下文件：",
  "ui": "<Box title=\"Files\">...</Box>",
  "metadata": {
    "usage": { "prompt_tokens": 1024, "cached_tokens": 800 },
    "visualHeat": 25.4
  }
}
```

## 代码结构

- `src/app/aios/`：Web 端主入口
- `src/features/chat/`：核心交互逻辑 (Hooks, Components, API)
- `src/services/kernel/`：内核调度、感知注入与代谢算法
- `src/services/tml/`：TML 语义解析与 ANSI 渲染管线
- `src/schemas/`：物理常量与协议定义

## 文档索引

- 协议说明：`docs/README.md`
- 通信机制：`docs/communication/index.md`
- 版本演进：`docs/version.md`

## 开发约束

- **KV Cache 优化**：Perception Snapshot 已移至 Context 末尾以最大化缓存命中。
- **物理冗余**：避免在单一 `ui` 帧中堆砌过量组件，防止 `TML_CLIP` 物理裁剪。
- **错误自愈**：前端自动处理 404 Session 过期，实现无感重连。
