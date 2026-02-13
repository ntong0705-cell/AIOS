# AIOS PA-TML (Physical-Atomic TML) 重构执行计划

## 1. 架构愿景：ACUI (Agent-Centric UI)
通过意图 (Intent)、虚拟 (Virtual) 与物理 (Physical) 的解耦，确保主 Agent 的注意力资源集中在逻辑决策，而非像素计算。

```mermaid
graph TD
    subgraph "Layer 2: 意图层 (Main-Agent)"
        Intent[语义组件意图] -->|逻辑描述| UI_Arch
    end

    subgraph "Layer 1: 细化层 (Sub-Agent)"
        UI_Arch[UI-Architect] -->|查询组件库| Atoms(原子 TML 组合)
    end

    subgraph "Layer 0: 物理层 (Kernel)"
        Atoms -->|布局计算| Buffer[物理网格渲染]
    end

    style Intent fill:#f96,stroke:#333
    style UI_Arch fill:#69f,stroke:#333
    style Atoms fill:#9f6,stroke:#333
```

## 2. 核心原子定义 (The Trinity)
系统仅支持三个基础原语，通过“乐高式”组装构建万物。

| 原子 | 物理隐喻 | 职责 | 属性令牌 (Tailwind-like) |
| :--- | :--- | :--- | :--- |
| **`<Box>`** | **空间 (Matter)** | 布局分配、物理边界、背景、层级 | `w-f/h`, `p-1`, `gap-1`, `border-s`, `dir-r/c` |
| **`<Text>`** | **信息 (Light)** | 可见字符、色彩表达、样式、对齐 | `c-1..n`, `f-bold`, `align-s/c/e` |
| **`<Slot>`** | **因果 (Causality)** | 交互锚点绑定、逻辑 ID、反馈回路 | `id-xxx`, `type-focus/click`, `meta-data` |

### 2.1 组装模板 (Molecular Templates)
`UI-Architect` 将语义意图拆解为以下标准原子组合：

```mermaid
classDiagram
    class Molecule_Button {
        +Slot id
        +Box border-s
        +Text label
    }
    class Molecule_Progress {
        +Box track (c-muted)
        +Box bar (c-primary)
    }
    class Molecule_Input {
        +Slot id (focus-state)
        +Box border-double
        +Text value
    }
    Molecule_Button ..> Layer0_Atoms
    Molecule_Progress ..> Layer0_Atoms
    Molecule_Input ..> Layer0_Atoms
```

## 3. 交互闭环：因果反馈 (Causal Loop)
通过 `<Slot>` 建立从物理点击到 Agent 认知的确定性通路，确保“无观测不动作”。

```mermaid
sequenceDiagram
    participant Agent as Main-Agent (Intent)
    participant Arch as UI-Architect (Sub-Agent)
    participant Kernel as Render Kernel
    participant User as Human/Environment

    Agent->>Arch: <Button id='submit'>
    Arch->>Kernel: <Slot id='submit'><Box>...
    Kernel->>User: 呈现物理像素
    User->>Kernel: 触发物理坐标
    Kernel->>Agent: { "event": "active", "id": "submit" }
    Note over Agent: 捕获因果反馈，驱动逻辑状态机
```

## 4. 注意力防火墙 (Attention Firewall)

### 4.1 语义颜色与尺寸脱敏
*   **规则 1**：主 Agent 禁止感知颜色，统一使用 `c-1` (Primary), `c-2` (Success) 等令牌。
*   **规则 2**：主 Agent 不允许感知网格细节，仅使用 `w-f` (Full), `w-h` (Hug) 等关系属性。

### 4.2 决策流程细化
```mermaid
graph LR
    subgraph "UI-Architect 决策逻辑"
        direction TB
        Recv[接收语义 TML] --> Map[查询分子模板]
        Map --> Env[感知屏幕环境约束]
        Env --> Gen[生成 Layer 0 原子代码]
        Gen --> Output[发送至渲染内核]
    end
```

## 5. 执行阶段 (Execution Phases)

### Phase 1: 原子化内核重构
*   清理 `tags.ts`，将 `List`, `Input` 等降级为内部 `Box`+`Text` 模板。
*   重构 `Box` 支持 `dir-r/c`, `align-s/c/e` 及 `gap` 令牌。

### Phase 2: 布局自适应引擎
*   实现 `w-f` (Fill) 和 `w-h` (Hug) 的递归高度计算。
*   实现 `AutoJustify` 算法，自动分配剩余字符空间。

### Phase 3: 子代理中台化
*   构建 `UI-Architect` 子代理 Prompt 体系。
*   实现 Agent 消息拦截器，自动化翻译语义意图。
