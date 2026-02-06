# AIOS 架构与哲学专家咨询报告
**版本：** 1.0 (Draft)
**目标：** 构建 30x20 极简空间下的高沉浸感、逻辑完备的 AI 操作系统。

---

## 1. 结构与工程支柱 (Structure & Engineering)

### 1.1 OS 架构专家：微内核与 VFS 哲学
- **微内核 (Microkernel)：** 内核仅负责消息分发（IPC）与资源调度。应用逻辑应在隔离的应用上下文中运行。
- **万物皆文件 (VFS)：** 所有的系统资源（UI、硬件状态、服务）均通过 `EXEC_SYS` 以文件路径形式访问（如 `/dev/ui`, `/sys/memory`）。
- **生命周期管理：** 引入 Android 式生命周期（`onCreate`, `onResume`），并建立“软中断”机制，允许后台任务唤醒 Agent。
- **能力模型 (Capabilities)：** 基于白名单的权限管理，应用访问敏感资源必须显式申请。

### 1.2 LLM 工程专家：指令集与上下文管理
- **混合 Tooling：** `UPDATE_UI` 作为独立热路径 Tool，其余功能通过统一的 `EXEC_SYS(path, method, payload)` 系统调用实现。
- **上下文分片 (Sharding)：** 动态注入 Prompt。仅在进入特定应用时加载其相关的 Tool 定义与知识库。
- **语义快照反馈：** 渲染器回传的 Snapshot 应包含语义标记（如 `@1`），而非纯文本，以降低 Agent 的空间计算压力。

---

## 2. 视觉与符号美学 (Visual & Symbolic Language)

### 2.1 Retro-Computing 专家：空间经济学
- **3-Layer 布局：** 
    - **Header (Row 0):** 系统状态与图标。
    - **Body (Row 1-18):** 纯净工作区。
    - **Footer (Row 19):** 快捷键提示与旋转器。
- **装饰即浪费：** 禁止嵌套边框，使用单横线 `─` 分割区域。
- **符号语言：** 
    - 使用 `█` (Full Block) 实现高密度进度条。
    - 使用旋转器 `/ - \ |` 在 30x20 空间传达“运行感”。
    - 按钮简化为 `< OK >` 或 `[ OK ]`。

### 2.2 符号学专家：语义句柄与 UI 语法
- **UI 即投影：** UI 是 Agent 伸向用户的感官投影，Props 是其语义形容词。
- **确定性引用 (@Ref)：** 渲染器自动为交互组件生成序号。Agent 通过 `CLICK @1` 操作，而非坐标。
- **上下文锁定：** 同样的符号（如 `>`）在不同容器（Box/List）中通过 `semanticRole` 字段锁定其特定含义。

---

## 3. 生命力与沉浸感 (Immersion & Vitality)

### 3.1 游戏化设计专家：系统代谢模型
- **拟人化代谢：** 
    - **电量 (Energy) = Token 配额**。
    - **热度 (Heat) = 推理速度**。
    - **认知负载 (Load) = Context 长度**。
- **交互多汁性 (Juiciness)：** 引入打字机特效 (`animation: "typewriter"`) 和边框闪烁，赋予系统“物理质感”。
- **错误的美学：** 错误不再是死机，而是“逻辑干扰”，通过 `░ ▒ ▓` 字符实现视觉抖动和信号干扰效果。

---

## 4. 逻辑与安全性 (Logic & Safety)

### 4.1 形式化方法专家：状态确定性
- **状态公理：** 使用 TypeScript 的“可辨识联合”类型强制互斥 SystemMode，杜绝状态重叠。
- **渲染不变性 (Invariants)：** 
    - 宽度必须 >= 2（边框完整性）。
    - 渲染结果严禁超过 30x20。
- **看门狗机制：** 基于“能量衰减”和“VDOM Hash 历史记录”检测并终结 Agent 的无效死循环。
- **语义验证：** 建立 Verifier 模块，对比 Agent 原始意图与 Renderer 生成结果的结构一致性。

---

## 5. 执行清单 (Action Items)
1. [ ] **协议层：** 修改 `core.d.ts`，支持 `flexWeight`, `semanticRole` 和 `SystemMode` 的联合类型。
2. [ ] **渲染层：** 在 `AIOSRenderer` 中增加 `Ref` 自动化标注逻辑。
3. [ ] **内核层：** 实现 `EXEC_SYS` 统一分发器与基于 VFS 的隐喻。
4. [ ] **反馈层：** 在 `KernelBridge` 中注入代谢数据（Energy/Heat/Load）。
5. [ ] **视觉层：** 增加 `Classic` 边框风格与旋转器动效。
