# Context Dehydration & Perception Loop

AIOS 通过 **历史脱水 (Dehydration)** 与 **垫底感知 (Tail Injection)** 实现 KV Cache 优化与逻辑连续性。

## 核心机制

### 1. 历史脱水 (Context Dehydration)
每轮对话前，Kernel 对历史消息执行动态压缩，确保语义留存的同时剥离视觉与思维冗余。

```mermaid
graph TD
    RAW[原始消息历史] -->|过滤| DE[脱水处理]
    DE --> T1[卸载 Thought: 释放上下文空间，稳定 Cache]
    DE --> T2[保留 Chat/UI: 维持语义语境与结构化状态]
    DE --> T3[卸载 Snapshot: 移除历史视觉冗余]
    T1 & T2 & T3 --> FINAL[稳定历史前缀 Stable History]
```

### 2. 垫底感知与缓存固化
采用“动态尾部，静态身体”架构，最大化云端推理引擎的 KV Cache 命中率。

```mermaid
sequenceDiagram
    autonumber
    participant H as Stable History (N-1)
    participant U as User Input (N)
    participant S as Snapshot (N)
    participant AI as AIOS Core (LLM)

    Note over H, S: Context Construction (r.n)
    
    rect rgb(240, 245, 255)
        H->>AI: 发送脱水历史 (100% Cache Hit)
    end
    
    U->>AI: 当前指令 (New Compute)
    S->>AI: 垫底快照 (<- Perception Injection)
    
    Note right of AI: 推理并产出 r.n
    
    AI-->>H: r.n 经过脱水 (Strip Thought/Snapshot) 后转入 Stable History
    Note over H: 第 N 轮变量在 N+1 轮“固化”为常量
```

## 架构优势

| 维度 | 方案 | 结果 |
| :--- | :--- | :--- |
| **KV Cache** | 稳定前缀 + 唯一变动尾部 | 响应延迟 (TTFT) 接近恒定 |
| **上下文容量** | 实时卸载历史 Thought | 极大延长有效记忆窗口，支持超长对话 |
| **物理感知** | 80x40 垫底注入 | 消除视觉残影，感知实时物理状态 |

## 相关参考
- 协议定义: `api.md`
- 性能指标: `../devtools/performance.md`
