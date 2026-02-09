# AIOS Agent Communication Protocol (The Bus Protocol)

## 1. The "Dimension Wall" Warning
*   **Problem:** Executing AIOS kernel calls directly within interactive shells (like `npx tsx`) will lead to **process hanging** due to stream misalignment and network latency.
*   **Rule:** Agents MUST NOT use synchronous blocking CLI calls for real-world API interactions. Use the asynchronous file-based bus.

## 2. The Bus Architecture (Inbox/Outbox)
To interact with AIOS, use the asynchronous file-based bus located at the project root.

### Directory Structure: `aios_bus/`
- `inbox/`: **Drop Zone**. Place `.mail` files here to trigger actions.
- `processing/`: **Lock Zone**. Internal use for atomic task locking.
- `outbox/`: **Result Zone**. System writes `.ack` and `.receipt` files here.
- `sessions/`: **Memory Zone**. Persistent storage for multi-turn conversation history.
- `logs/`: **Archive Zone**. Completed mail files are moved here for auditing.

## 3. Data Schema

### Mail (`.mail`)
```json
{
  "id": "string",        // Unique Job ID (UUID recommended)
  "sessionId": "string", // Persistence ID for the agent's memory
  "message": "string"    // User/Agent instruction
}
```

### Acknowledgment (`.ack`)
*Automatically generated once the kernel picks up the mail.*
```json
{
  "status": "processing",
  "timestamp": number
}
```

### Receipt (`.receipt`)
```json
{
  "mailId": "string",
  "sessionId": "string",
  "success": "boolean",
  "status": "completed" | "failed",
  "snapshot": "string",  // 30x20 ASCII Preview
  "content": "string",   // Raw TML Output
  "error": "string?",
  "timestamp": "number"
}
```

## 4. Quickstart: Your First Turn

1. **Start the Kernel Daemon**:
   Ensure a terminal is running the bus processor:
   ```bash
   npx tsx scripts/aios-enhanced-daemon.ts
   ```

2. **Send a Request**:
   Create `aios_bus/inbox/test_01.mail`:
   ```json
   {
     "id": "task_001",
     "sessionId": "dev_session",
     "message": "Draw a small box with the text 'AIOS ACTIVE'"
   }
   ```

3. **Monitor Status**:
   - Check for `aios_bus/outbox/test_01.ack` (Confirms processing started).
   - Wait for `aios_bus/outbox/test_01.receipt` (The result is ready).

4. **Verify Persistence**:
   Check `aios_bus/sessions/dev_session.json` to see how the kernel remembered the interaction.

## 5. System Robustness & Recovery
- **Stuck Tasks**: If a task stays in `processing/` for > 60s (due to a crash), the kernel will automatically recover it back to `inbox/` on the next cycle.
- **Corrupt Mail**: Invalid JSON files are automatically moved to `logs/` to prevent bus clogging.
- **Archiving**: All processed mail is archived in `logs/` with a timestamp prefix for audit trails.

