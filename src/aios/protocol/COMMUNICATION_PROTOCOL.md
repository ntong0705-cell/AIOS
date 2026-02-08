# AIOS Agent Communication Protocol (The Bus Protocol)

## 1. The "Dimension Wall" Warning
*   **Problem:** Executing AIOS kernel calls directly within interactive shells (like `npx tsx`) will likely lead to **process hanging** due to stream misalignment and network latency.
*   **Rule:** Agents MUST NOT use synchronous blocking CLI calls for real-world API interactions.

## 2. The Bus Architecture (Inbox/Outbox)
To interact with AIOS, use the asynchronous file-based bus located at the project root.

### Directory Structure: `aios_bus/`
- `inbox/`: Place `.mail` files here to trigger actions.
- `processing/`: Used internally for atomic task locking.
- `outbox/`: System writes `.receipt` files here upon completion.
- `sessions/`: Persistent storage for multi-turn conversation history.

## 3. Data Schema

### Mail (`.mail`)
```json
{
  "id": "string",        // Unique Job ID
  "sessionId": "string", // Persistence ID
  "message": "string"    // User/Agent instruction
}
```

### Receipt (`.receipt`)
```json
{
  "mailId": "string",
  "sessionId": "string",
  "success": "boolean",
  "snapshot": "string",  // 30x20 ASCII Preview
  "content": "string",   // Raw TML Output
  "error": "string?",
  "timestamp": "number"
}
```

## 4. Recommended Workflow for Agents
1. Generate a UUID for your task.
2. Write `aios_bus/inbox/{UUID}.mail`.
3. Periodically check for `aios_bus/outbox/{UUID}.receipt`.
4. Read the `snapshot` to perceive the physical result.

## 5. Benefits
- **Non-blocking**: Avoids interactive terminal deadlocks.
- **Concurrent**: Multiple agents can drop mail simultaneously.
- **Stateful**: Sessions persist even if the testing agent restarts.
