# AIOS Architecture Manifest

## 1. Core Philosophy
**"The Server is the Computer."**
AIOS is a remote terminal environment where the logic, state, and rendering occur on the server. The client is a dumb display.

**"Everything is a File."**
All system resources, hardware states (Energy, Heat), and UI components are abstracted as a Virtual File System (VFS). Interaction occurs via Syscalls (READ/WRITE/EXEC) on paths like `/sys/energy` or `/dev/ui`.

## 2. The Core Loop
The system operates on a strictly synchronous "Turn-Based" loop, driven by the Agent.

```mermaid
sequenceDiagram
    participant U as User (Client)
    participant B as Bridge (API)
    participant K as Kernel (Agent)
    participant R as Renderer (Ink)

    Note over U, R: Idle State
    U->>B: Input ("Open File Manager")
    B->>K: Forward Action
    
    rect rgb(240, 240, 240)
        Note right of K: 1. Thinking Phase
        K->>K: Analyze Input + Metabolism
        
        Note right of K: 2. Action Phase
        K->>K: Syscall: EXEC_SYS(write, /sys/mode, APP:FILES)
        
        Note right of K: 3. Render Phase
        K->>R: Send VDOM (flexWeight/compact)
        R-->>K: Return ANSI Snapshot (30x20)
    end
    
    K->>B: Stream Response (Text + Snapshot)
    B->>U: Update Terminal Display
```

## 3. State Machine (Abstract)

The Agent *must* respect the following high-level state transitions (SystemMode).

```mermaid
stateDiagram-v2
    [*] --> BOOT : Power On
    BOOT --> ROOT : Init Success
    
    state ROOT {
        IDLE --> THINKING : User Input
        THINKING --> EXECUTING : Syscall (EXEC_SYS)
        EXECUTING --> IDLE : Syscall Result
    }

    state APP {
        ROOT --> APP_RUNNING : Launch App
        APP_RUNNING --> APP_SUSPENDED : Interrupt
        APP_SUSPENDED --> APP_RUNNING : Resume
    }

    APP_RUNNING --> ROOT : Exit App
```

## 4. Architectural Constraints

### The Kernel (Brain)
1.  **Microkernel Design:** The Kernel is an orchestrator. It handles message passing and tool dispatching but delegates specific app logic to sub-contexts.
2.  **Statelessness:** All state must be persisted in `ISession` (SQLite). The Kernel logic is a pure function of `(Input, State) -> (Action, NewState)`.
3.  **Metabolism Awareness:** The Kernel must monitor `energy` (Token budget) and `heat` (Reasoning density).

### The Renderer (View)
1.  **30x20 Invariant:** The Renderer *must* enforce a hard resolution of 30x20 characters. Any content exceeding this must be clipped.
2.  **Ref-based Interaction:** The Renderer automatically generates numeric IDs (`@1`, `@2`) for interactive VDOM nodes to eliminate spatial hallucination.
3.  **Symbolic Language:** Use high-density characters (e.g., `█`, `░`) and minimal borders to maximize space.

### The Protocol (Law)
1.  All data crossing boundaries must be validated by `schema.ts`.
2.  `EXEC_SYS` is the only way to interact with the host system or internal state.

