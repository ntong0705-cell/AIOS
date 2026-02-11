# SPEC-001: 基础代谢与总线可靠性规范

## 1. 通信总线持久化 (Bus Persistence)
- **保留机制**：`aios_bus/outbox` 必须保留最近 10 次交互的回执，禁止即时物理删除。
- **验证机制**：SDK 投递后必须进行落盘确认。

## 2. 代谢模型演化 (Metabolism Evolution)
- **基础代谢率 (BMR)**：每轮交互强制扣除 0.5 Energy，消除“装死奖励”。
- **空转保护**：内核在无任务时进入 IDLE 状态，停止热量累积。

## 3. 交互确定性 (Deterministic Interaction)
- **防幻觉自锁**：当 inbox 为空时，严禁触发 LLM 推理。
- **标准回执**：无指令时仅返回系统心跳 TML。
