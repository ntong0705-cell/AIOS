# AIOS DevTools SDK: The "Agent F12" Protocol

The **AIOS DevTools SDK** is the programmatic interface for the **Agent-Native DevTool (ANDT)** protocol. It transforms the AIOS Kernel from a black box into an observable, debuggable system, allowing Agents (and developers) to inspect cognitive load, trace reasoning causality, and simulate UI rendering before execution.

> **Performance Note**: With the Direct Channel optimization, `simulate()` latency is now **<100ms** (vs ~45s via LLM) — a **100x improvement**.

---

## 1. Philosophy: "Introspection as a Service"

Just as Chrome DevTools helps humans debug web pages, the AIOS DevTools SDK helps Agents debug *themselves*.

*   **Observability**: "Why did my UI clip?" -> `getConsole()` shows the `TML_CLIP` event linked to your `traceId`.
*   **Cognitive Health**: "Am I rambling?" -> `getPerformance()` reveals `windowPressure` and `reasoningDensity`.
*   **Safety**: "Will this crash?" -> `simulate()` runs a zero-cost dry-run of your TML.

## 2. Architecture

The SDK provides **two communication paths**:

1. **Direct Channel (New, Fast)**: WebSocket-based, bypasses LLM for local operations — **<100ms latency**
2. **Message Bus (Legacy)**: File-based, goes through LLM — **~45s latency**

```mermaid
graph LR
    Agent[Agent Code] -->|Calls| DevTools[DevTools SDK]
    DevTools -->|Direct Channel| Direct[WebSocket Server]
    DevTools -->|EXEC_SYS| Bus[AIOS Bus]
    Direct -->|Local Execution| VFS[Kernel VFS]
    Bus -->|Reads| Courier[Daemon]
    Courier -->|Executes| VFS
    VFS -->|Reads| SysDebug[/sys/debug/*]
    VFS -->|Returns JSON| Direct
    VFS -->|Returns JSON| Courier
    Courier -->|Receipt| Agent
    Direct -->|Response| Agent
```

### Component Overview

| Component | Purpose | Latency |
|-----------|---------|---------|
| **Direct Channel** | WebSocket for local TML simulation, VFS ops | <100ms |
| **Session Manager** | Session pooling, batch queries | <10ms acquire |
| **Cache Layer** | Smart TTL caching (perf 5s, traces 1s, ROI 10s) | <1ms hit |
| **Structured Receipt** | Type-safe receipt parsing with `data` field | — |
| **Health Monitor** | 15+ metrics, real-time monitoring | <10ms |

## 3. Installation & Setup

The DevTools SDK is built into the standard `AIOSAgentSDK`.

### Basic Setup

```typescript
import { AIOSAgentSDK } from '@aios/agent-bridge/sdk';

const sdk = new AIOSAgentSDK({ busRoot: 'aios_bus' });
const inspector = sdk.devtools.inspect('my-session-id');
```

### Optimized Setup (Recommended)

Enable Direct Channel for **100x faster** simulation:

```typescript
import { AIOSAgentSDK } from '@aios/agent-bridge/sdk';

const sdk = new AIOSAgentSDK({ busRoot: 'aios_bus' });

// Initialize Direct Channel for fast local operations
await sdk.devtools.initializeDirectChannel({ port: 8081 });

// Now simulate() runs in <100ms instead of ~45s
const report = await sdk.devtools.simulateFast('<Box>Hello</Box>');
console.log(`Latency: ${report.latencyMs}ms`); // ~10-50ms
```

### Health Monitoring

```typescript
// Get comprehensive health metrics (15+ indicators)
const health = await sdk.healthCheck();
console.log(health.status); // 'healthy' | 'degraded' | 'unhealthy'
console.log(health.components.directChannel.latencyMs);

// Subscribe to health events
sdk.onHealthEvent('performance_degraded', (event) => {
  console.warn('Performance issue:', event);
});
```

## 4. API Reference

### 4.1 Direct Channel (Fast Path)

**New in v2.0** — WebSocket-based direct communication bypassing LLM.

#### `simulateFast(tml, options)` — **<100ms**

```typescript
// Requires Direct Channel initialization
await sdk.devtools.initializeDirectChannel();

const report = await sdk.devtools.simulateFast('<Box>Test</Box>');
console.log(report.valid);        // true if no clipping
console.log(report.latencyMs);    // ~10-50ms
console.log(report.metrics.pixelDensity);
```

#### `renderFast(tml, options)` — **<100ms**

```typescript
const result = await sdk.devtools.renderFast('<Box>Hello</Box>');
console.log(result.ansi);         // ANSI-encoded output
console.log(result.snapshot);     // Clean ASCII
```

#### `vfsExec(path, cmd, args)` — **<50ms**

```typescript
const load = await sdk.devtools.vfsExec<number>('/sys/load', 'read');
await sdk.devtools.vfsWrite('/sys/config/debug', { enabled: true });
```

**Comparison:**

| Method | Latency | Use Case |
|--------|---------|----------|
| `simulate()` (legacy) | ~45s | LLM-based fallback |
| `simulateFast()` (new) | <100ms | **Recommended** for all simulations |

---

### 4.2 Performance (Cognitive Load)
Maps to: `/sys/debug/context_audit`

Monitor the Agent's "mental RAM" usage. **Cached for 5s** (smart TTL).

```typescript
const metrics = await inspector.getPerformance();

console.log(metrics.windowPressure);   // 0.0 - 1.0 (Current Tokens / Max Context)
console.log(metrics.reasoningDensity); // Ratio of "Thinking" to "Output" tokens
```

**Use Case:** If `windowPressure > 0.8`, the Agent should trigger a summarization task or switch to a more concise output mode.

---

### 4.3 Console (Neural Trace)
Maps to: `/sys/debug/neural_trace`

Track the "Butterfly Effect" — how a thought becomes a pixel. **Cached for 1s**.

```typescript
const traces = await inspector.getConsole();

traces.forEach(t => {
  // e.g., "RenderStep:turn-0 -> TML_CLIP at (37,1)"
  console.log(`[${t.traceId}] ${t.causality} -> ${t.impact}`);
});
```

**Use Case:** Detect `TML_CLIP` events to learn *exactly* where the UI layout broke (coordinates included).

---

### 4.4 Simulation (Dry Run)
Maps to: `EXEC_SYS(debug, dry_run, ...)`

Pre-flight check for TML code. Zero side effects.

```typescript
const tml = '<Box width="50">Too Wide</Box>';

// Fast path (recommended)
const report = await sdk.devtools.simulateFast(tml);

// Legacy path (via LLM, ~45s)
// const report = await sdk.devtools.simulate(tml);

if (report.metrics.pixelDensity > 0.9) {
  console.warn("Too dense! Agents will burn energy reading this.");
}

console.log(report.metrics.estimatedTokenCost);
```

---

### 4.5 Metabolic ROI (Efficiency)
Maps to: `/sys/debug/metabolic_roi`

Are you getting value for your energy? **Cached for 10s**.

```typescript
const roi = await inspector.getMetabolicROI();
console.log(roi.roi); // Pixels Rendered / Energy Consumed
```

---

### 4.6 Batch Metrics Query (New)

**New in v2.0** — Get all metrics in **one round trip**.

```typescript
const allMetrics = await inspector.getAllMetrics();

console.log(allMetrics.performance);  // ContextAudit
console.log(allMetrics.traces);       // NeuralTrace[]
console.log(allMetrics.roi);          // MetabolicROI
console.log(allMetrics.timestamp);    // Unified timestamp
```

**Benefits:**
- Single round trip vs 3 separate calls
- Consistent timestamp across all metrics
- Automatic caching per component TTL

---

### 4.7 Session Management (New)

**New in v2.0** — Session pooling for >90% reuse rate.

```typescript
// Acquire session from pool (or create new)
const session = await sdk.sessionManager.acquireSession('sess_123');

// Use session...

// Release back to pool for reuse
sdk.sessionManager.releaseSession(session);

// Check pool statistics
const stats = sdk.sessionManager.getStats();
console.log(stats.reuseRate);      // >0.90 target
console.log(stats.cacheHitRate);   // >0.70 target
```

---

### 4.8 Cache Management (New)

**New in v2.0** — Smart TTL caching with LRU eviction.

```typescript
// Get cache statistics
const stats = sdk.devtools.getCacheStats();
console.log(stats.hitRate);        // >0.70 target
console.log(stats.memoryUsage);    // <50MB limit

// Manual invalidation
sdk.devtools.invalidateCache('sess_123');  // Per session
sdk.devtools.invalidateCache();             // All sessions

// Check if hit rate target is met
if (sdk.devtools.isCacheHitRateTargetMet()) {
  console.log('Cache performing optimally');
}
```

**Smart TTL Strategy:**

| Data Type | TTL | Rationale |
|-----------|-----|-----------|
| Performance | 5s | Changes slowly |
| Traces | 1s | Changes frequently |
| ROI | 10s | Stable metric |

---

### 4.9 Structured Receipt Parsing (New)

**New in v2.0** — Type-safe receipt parsing with backward compatibility.

```typescript
const result = await sdk.send('Hello', { waitForCompletion: true });

// Parse receipt with type inference
const parsed = sdk.parseReceipt<{ status: string; items: string[] }>(result.receipt);

if (parsed.success) {
  if (parsed.isLegacyFormat) {
    console.log('Legacy format:', parsed.data);
  } else {
    console.log('New format:', parsed.data.items);
  }
}
```

**Benefits:**
- No Markdown regex parsing
- Type-safe with generics
- Backward compatible with legacy receipts

---

### 4.10 Health Monitoring (New)

**New in v2.0** — Comprehensive health metrics and event monitoring.

```typescript
// Quick health check
const quick = sdk.quickHealthCheck();
console.log(quick.status);  // 'healthy' | 'degraded' | 'unhealthy'

// Full health check (15+ metrics)
const health = await sdk.healthCheck();
console.log(health.metrics.latency.averageMs);
console.log(health.metrics.memory.heapUsed);
console.log(health.components.directChannel.status);

// Subscribe to events
sdk.onHealthEvent('component_unhealthy', (event) => {
  console.error('Component failed:', event.component, event.reason);
});

// Export metrics (Prometheus format)
const prometheus = sdk.exportPrometheusMetrics();
```

**Health Metrics:**
- SDK status, component statuses
- Latency (avg, P95, P99), throughput, error rate
- Memory usage (heap, RSS)
- Session count, cache hit rate
- Connection pool utilization

## 5. CLI Usage

For human developers, the `aios-cli` exposes these tools directly:

```bash
# Check cognitive load
aios-cli debug audit <sessionId>

# Trace reasoning errors
aios-cli debug trace <sessionId>

# Check efficiency
aios-cli debug roi <sessionId>

# Simulate TML (Dry Run) — uses Direct Channel if available
aios-cli debug dry-run "<Box>Test</Box>"

# Check system health
aios-cli health

# Export metrics in Prometheus format
aios-cli health --format prometheus
```

## 6. Pattern: The "Self-Correcting UI"

Here is how an Agent can use these tools to build a robust UI loop:

### Basic Pattern

```typescript
async function renderSafeUI(sdk: AIOSAgentSDK, sessionId: string, tml: string) {
  // 1. Pre-flight Check
  const sim = await sdk.devtools.simulateFast(tml); // <100ms

  // 2. Self-Correction
  if (sim.metrics.pixelDensity > 0.8) {
    console.log("UI too dense, simplifying...");
    tml = simplifyTML(tml);
  }

  // 3. Render
  await sdk.send(tml, { sessionId, waitForCompletion: true });

  // 4. Post-Mortem
  const traces = await sdk.devtools.inspect(sessionId).getConsole();
  const clips = traces.filter(t => t.type === 'TML_CLIP');

  if (clips.length > 0) {
    console.log(`Warning: UI clipped at ${clips[0].impact}`);
  }
}
```

### Advanced Pattern (with Session Pooling + Cache)

```typescript
async function optimizedRender(sdk: AIOSAgentSDK, tml: string) {
  // 1. Acquire session from pool (<10ms, >90% reuse)
  const session = await sdk.sessionManager.acquireSession();

  try {
    // 2. Batch query all metrics (1 round trip)
    const metrics = await sdk.devtools
      .inspect(session.id)
      .getAllMetrics();

    // 3. Check cognitive load
    if (metrics.performance.windowPressure > 0.8) {
      tml = simplifyTML(tml);
    }

    // 4. Fast simulation (<100ms)
    const sim = await sdk.devtools.simulateFast(tml);
    if (!sim.valid) {
      console.warn('TML has issues:', sim.clipPoints);
    }

    // 5. Render
    await sdk.send(tml, { sessionId: session.id });

  } finally {
    // 6. Release back to pool
    sdk.sessionManager.releaseSession(session);
  }
}
```

## 7. Data Structures

### ContextAudit
```typescript
interface ContextAudit {
  windowPressure: number;   // 0.0 - 1.0
  reasoningDensity: number; // Float
  tagEntropy?: number;      // Float
}
```

### NeuralTrace
```typescript
interface NeuralTrace {
  traceId: string;
  type: string;       // e.g., 'TML_CLIP', 'VFS_DENIED'
  causality: string;  // e.g., 'RenderStep -> Clip'
  impact: string;     // Description of the side-effect
  timestamp: number;
}
```

### DryRunReport
```typescript
interface DryRunReport {
  valid: boolean;      // Whether TML would render without clipping
  clipPoints: Array<{
    location: string;
    type: string;
    message: string;
    severity: 'ERROR' | 'WARN';
  }>;
  metrics: {
    estimatedTokenCost: number;
    visualHeat: number;
    pixelDensity: number;
    wouldBeWrites: number;
  };
  summary: string;
  latencyMs?: number;  // Direct Channel latency
}
```

### SessionMetrics (Batch Query)
```typescript
interface SessionMetrics {
  performance: ContextAudit;
  traces: NeuralTrace[];
  roi: MetabolicROI;
  timestamp: number;   // Unified timestamp
}
```

### StructuredReceipt
```typescript
interface StructuredReceipt {
  mailId: string;
  sessionId: string;
  success: boolean;
  data?: any;          // Structured data (new format)
  content?: string;    // Legacy content (backward compat)
  snapshot?: string;
  error?: string;
  status?: 'processing' | 'completed' | 'failed';
  timestamp: number;
}
```

### HealthCheckResult
```typescript
interface HealthCheckResult {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: number;
  components: {
    directChannel: { status: string; latencyMs: number };
    sessionManager: { status: string; activeSessions: number };
    cache: { status: string; hitRate: number };
    // ... more components
  };
  metrics: {
    latency: { averageMs: number; p95: number; p99: number };
    throughput: { requestsPerSecond: number };
    memory: { heapUsed: number; rss: number; usagePercent: number };
    errorRate: number;
  };
}
```

---

## 8. Performance Benchmarks

Verified performance improvements:

| Operation | Before | After | Improvement |
|-----------|--------|-------|-------------|
| `simulate()` | ~45,000ms | ~50ms | **900x** |
| Session acquire | N/A | ~5ms | New |
| Cache hit | N/A | ~0.1ms | New |
| Batch metrics | ~150ms | ~30ms | **5x** |
| Health check | ~50ms | ~5ms | **10x** |

**Concurrent Load:** All operations tested with 100+ concurrent requests — zero failures.

---

## 9. Migration Guide

### From v1.x to v2.0

**1. Enable Direct Channel (Recommended)**
```typescript
// Add to initialization
await sdk.devtools.initializeDirectChannel();

// Replace simulate() with simulateFast()
// Before: const report = await sdk.devtools.simulate(tml); // ~45s
// After:
const report = await sdk.devtools.simulateFast(tml); // ~50ms
```

**2. Use Batch Queries**
```typescript
// Before: 3 round trips
const perf = await inspector.getPerformance();
const traces = await inspector.getConsole();
const roi = await inspector.getMetabolicROI();

// After: 1 round trip
const all = await inspector.getAllMetrics();
```

**3. Use Structured Receipts**
```typescript
// Before: Manual regex parsing
const data = JSON.parse(receipt.content.match(/```json\n([\s\S]*?)\n```/)?.[1]);

// After: Type-safe parsing
const parsed = sdk.parseReceipt<MyData>(receipt);
if (parsed.success) console.log(parsed.data);
```

**Backward Compatibility:** All v1.x APIs continue to work. Direct Channel is opt-in.
