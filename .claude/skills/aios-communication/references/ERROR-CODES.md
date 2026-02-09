# AIOS Error Codes Reference

Quick reference for AIOS error codes and their solutions.

## SDK Error Codes

### TIMEOUT

**Error Class:** `AIOSAgentTimeoutError`

**Description:** The operation timed out while waiting for a receipt.

**Common Causes:**
- Daemon not running
- AI processing taking longer than expected
- Network connectivity issues
- Session queue backlog

**Solutions:**

```typescript
// 1. Increase timeout
try {
  const result = await sdk.send('Complex task', {
    waitForCompletion: true,
    timeout: 120000  // 2 minutes
  });
} catch (error) {
  if (isAIOSAgentTimeoutError(error)) {
    // 2. Check if receipt was eventually generated
    const receipt = await sdk.waitForReceipt(error.mailId, 60000);
    if (receipt) {
      console.log('Receipt found after extended wait');
    }
  }
}
```

**Checklist:**
- [ ] Is the daemon running? (`npx tsx scripts/aios-enhanced-daemon.ts`)
- [ ] Check daemon logs for errors
- [ ] Try with a longer timeout
- [ ] Verify API key is valid

---

### NETWORK_ERROR

**Error Class:** `AIOSAgentNetworkError`

**Description:** A network or I/O error occurred during the operation.

**Common Causes:**
- Cannot write to `aios_bus/inbox/`
- Disk full
- Permission denied
- File system corruption

**Solutions:**

```typescript
try {
  const result = await sdk.send('Hello');
} catch (error) {
  if (error instanceof AIOSAgentNetworkError) {
    console.error('Network error:', error.message);
    console.error('Original error:', error.cause);

    // Check directory permissions
    const fs = require('fs');
    const testFile = 'aios_bus/.write-test';
    try {
      fs.writeFileSync(testFile, 'test');
      fs.unlinkSync(testFile);
      console.log('Directory is writable');
    } catch (e) {
      console.error('Directory not writable:', e);
    }
  }
}
```

**Checklist:**
- [ ] Does `aios_bus/` directory exist?
- [ ] Are all subdirectories present? (`inbox/`, `outbox/`, `processing/`, `sessions/`, `logs/`)
- [ ] Check disk space: `df -h` (Linux/Mac) or check drive properties (Windows)
- [ ] Verify file permissions

---

### PROCESSING_ERROR

**Error Class:** `AIOSAgentProcessingError`

**Description:** AIOS failed to process the message.

**Common Causes:**
- Invalid API key
- AI model unavailable
- Malformed request
- Session corruption

**Solutions:**

```typescript
try {
  const result = await sdk.send('Task');
} catch (error) {
  if (error instanceof AIOSAgentProcessingError) {
    console.error('Processing failed:', error.message);
    console.error('Receipt error:', error.receiptError);

    // Check specific error patterns
    if (error.receiptError?.includes('API key')) {
      console.log('→ Check .env.local for valid API key');
    } else if (error.receiptError?.includes('rate limit')) {
      console.log('→ Wait and retry');
    }
  }
}
```

**Checklist:**
- [ ] Is API key valid and not expired?
- [ ] Check API provider status page
- [ ] Verify `.env.local` is properly formatted
- [ ] Try a simpler message

---

### INITIALIZATION_ERROR

**Error Class:** `AIOSAgentInitializationError`

**Description:** SDK failed to initialize.

**Common Causes:**
- Missing dependencies
- Invalid configuration
- WebSocket not available (when explicitly requested)

**Solutions:**

```typescript
// Use filesystem notifier if WebSocket unavailable
try {
  const sdk = new AIOSAgentSDK({
    notifierType: 'filesystem'  // More reliable
  });
} catch (error) {
  if (error instanceof AIOSAgentInitializationError) {
    console.error('Initialization failed:', error.message);
  }
}
```

**Checklist:**
- [ ] Run `npm install`
- [ ] Check Node.js version (>= 18)
- [ ] Verify `uuid` package is installed

---

## Daemon Error Patterns

### Mail Stuck in Processing

**Symptoms:**
- Receipt never generated
- `.mail` file remains in `processing/` directory

**Diagnosis:**
```bash
# Check for stuck files
ls -la aios_bus/processing/
```

**Solution:**
```bash
# Move stuck files back to inbox
mv aios_bus/processing/*.mail aios_bus/inbox/
```

Or use the diagnose script:
```bash
npx tsx .claude/skills/aios-communication/scripts/diagnose.ts --fix
```

---

### Session Not Found

**Symptoms:**
- `getSession()` returns `undefined`
- Session history empty

**Common Causes:**
- Wrong session ID
- Session file corrupted
- Session expired (cleaned up)

**Solution:**
```typescript
// Check if session exists before using
const session = await sdk.getSession(sessionId);
if (!session) {
  console.log('Session not found, creating new one');
  // Send without sessionId to create new session
  const result = await sdk.send('Hello', { waitForCompletion: true });
  sessionId = result.sessionId;
}
```

---

### WebSocket Connection Failed

**Symptoms:**
- `websocketConnected: false` in health check
- Fallback to filesystem notifier

**Common Causes:**
- Daemon not running with WebSocket support
- Port 8080 in use
- Firewall blocking connection

**Solution:**
```typescript
// Use filesystem notifier instead (more reliable)
const sdk = new AIOSAgentSDK({
  notifierType: 'filesystem'
});
```

---

## API Provider Errors

### 401 Unauthorized

**Cause:** Invalid or expired API key

**Solution:**
1. Check `.env.local` for correct key
2. Verify key at provider dashboard
3. Regenerate if necessary

### 429 Rate Limited

**Cause:** Too many requests

**Solution:**
```typescript
// Add retry with backoff
async function sendWithRetry(message: string, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await sdk.send(message, { waitForCompletion: true });
    } catch (error) {
      if (error instanceof AIOSAgentProcessingError &&
          error.receiptError?.includes('rate limit')) {
        const delay = Math.pow(2, i) * 1000;  // Exponential backoff
        console.log(`Rate limited, retrying in ${delay}ms...`);
        await new Promise(r => setTimeout(r, delay));
      } else {
        throw error;
      }
    }
  }
}
```

### 500 Internal Server Error

**Cause:** AI provider service issue

**Solution:**
- Check provider status page
- Wait and retry
- Try alternative provider

---

## File System Errors

### ENOENT (No such file or directory)

**Cause:** Directory or file doesn't exist

**Solution:**
```bash
# Create missing directories
mkdir -p aios_bus/{inbox,processing,outbox,sessions,logs}
```

### EACCES (Permission denied)

**Cause:** Insufficient permissions

**Solution:**
```bash
# Fix permissions (Linux/Mac)
chmod -R 755 aios_bus/

# Or on Windows, check folder properties
```

### ENOSPC (No space left on device)

**Cause:** Disk full

**Solution:**
```bash
# Check disk space
df -h

# Clean up old logs
rm -rf aios_bus/logs/*.mail
```

---

## Debugging Tips

### Enable Debug Logging

```typescript
const sdk = new AIOSAgentSDK({
  debug: true
});
```

### Check File System State

```typescript
import * as fs from 'fs';

function checkBusState() {
  const dirs = ['inbox', 'processing', 'outbox', 'sessions'];
  for (const dir of dirs) {
    const files = fs.readdirSync(`aios_bus/${dir}`);
    console.log(`${dir}/: ${files.length} files`);
  }
}
```

### Monitor Session Updates

```typescript
// Watch session file for changes
const sessionPath = `aios_bus/sessions/${sessionId}.json`;
fs.watchFile(sessionPath, () => {
  const session = JSON.parse(fs.readFileSync(sessionPath, 'utf-8'));
  console.log('Session updated:', session.turnCount);
});
```

---

## Quick Troubleshooting Flow

```
Error occurred
    ↓
Is it a timeout?
    ↓ YES → Check daemon is running
    ↓ NO
Is it a network error?
    ↓ YES → Check directory permissions
    ↓ NO
Is it a processing error?
    ↓ YES → Check API key and provider status
    ↓ NO
Run diagnose script:
    npx tsx .claude/skills/aios-communication/scripts/diagnose.ts --fix
```
