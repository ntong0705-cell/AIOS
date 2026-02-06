# AIOS Architecture Manifest

## 1. Core Philosophy
**"The Server is the Computer."**
AIOS is a remote terminal environment where the logic, state, and rendering occur on the server. The client is a dumb display.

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
        K->>K: Analyze Input + History
        
        Note right of K: 2. Action Phase
        K->>K: Call Tool: set_state(FILE_MANAGER)
        
        Note right of K: 3. Render Phase
        K->>R: Send VDOM State
        R-->>K: Return ANSI Snapshot (30x20)
    end
    
    K->>B: Stream Response (Text + Snapshot)
    B->>U: Update Terminal Display
```

## 3. State Machine (Abstract)

The Agent *must* respect the following high-level state transitions.

```mermaid
stateDiagram-v2
    [*] --> BOOT : Session Start
    
    state "Shell (Root)" as ROOT {
        BOOT --> IDLE : Init Success
        IDLE --> THINKING : User Input
        THINKING --> EXECUTING : Tool Call
        EXECUTING --> IDLE : Tool Result
    }

    state "Application Context" as APP {
        IDLE --> APP_RUNNING : Launch App
        APP_RUNNING --> APP_SUSPENDED : Switch Context
        APP_SUSPENDED --> APP_RUNNING : Resume
    }

    APP_RUNNING --> IDLE : Exit App
```

## 4. Architectural Constraints

### The Kernel (Brain)
1.  **No Direct DOM Access:** The Kernel *never* generates strings directly. It *must* manipulate the `IVirtualNode` tree.
2.  **Blind Execution:** The Kernel cannot "see" the screen unless it requests a `snapshot` from the Renderer.
3.  **Statelessness:** The Kernel implementation should be stateless between turns; all state is persisted in `ISession`.

### The Renderer (View)
1.  **Deterministic:** `f(State) -> ANSI String`. Same state always equals same string.
2.  **Sandboxed:** The Renderer has no network access and no knowledge of the Agent.
3.  **Resolution:** Hard-locked to **80x24** (Standard Terminal) or **30x20** (Mini Mode) based on config.

### The Protocol (Law)
1.  All data crossing boundaries must be validated by `io.schema.ts`.
2.  Ref IDs (`@id`) are ephemeral and only valid for the current turn.
