# DevTools Full API Reference

Source: `src/services/bridge/sdk/devtools/index.ts`

## `AIOSDevTools` (via `sdk.devtools`)

### Channel Management

```ts
tryAutoConnect(): Promise<void>
// Auto-discover and connect Direct Channel. Non-throwing, silent degradation.
// Called internally by all Fast methods.

initializeDirectChannel(url?: string): Promise<void>
// Manual connect. Auto-detects URL if omitted.

isDirectChannelConnected(): boolean

dispose(): void
// Disconnect Direct Channel, release SessionManager and cache.
```

### Fast Operations

```ts
simulateFast(tml: string, options?: { width?: number; height?: number }):
  Promise<DryRunReport & { latencyMs?: number }>
// Returns: { valid, clipPoints, metrics: { estimatedTokenCost, visualHeat, pixelDensity, wouldBeWrites }, summary, latencyMs }
// Fallback: legacy simulate() if Direct Channel unavailable.

renderFast(tml: string, options?: { width?: number; height?: number; dryRun?: boolean }):
  Promise<RenderResult & { latencyMs?: number }>
// Returns: { ansi, latencyMs, ... }
// No fallback — throws if Direct Channel unavailable.

vfsExec<T>(path: string, operation: 'read' | 'write' | 'exec', data?: unknown): Promise<T>
// No fallback — throws if Direct Channel unavailable.
// write data: any JSON-serializable value
// exec data: { cmd: string; args?: unknown[] }
```

### Legacy Operations

```ts
simulate(tml: string): Promise<SimulationReport>
// LLM-based, ~45s latency. Deprecated in favor of simulateFast.
```

### Diagnostics

```ts
inspect(sessionId: string): SessionInspector
getAllMetrics(sessionId: string, options?): Promise<SessionMetrics>
getDirectChannelStats(): Promise<{ connected: boolean; stats?: { totalRequests, failedRequests, averageLatencyMs, connectedClients, startedAt } }>
```

### Cache

```ts
getCacheStats(): CacheStats          // { hits, misses, hitRate, memoryBytes }
invalidateCache(sessionId: string): void
isCacheHitRateTargetMet(): boolean   // true if hitRate > 70%
getCache(): DevToolsCache
getSessionManager(): SessionManager
```

---

## `SessionInspector` (via `sdk.devtools.inspect(sessionId)`)

```ts
getPerformance(): Promise<ContextAudit>
// { windowPressure: number, reasoningDensity: number, tagEntropy?: number }

getConsole(): Promise<NeuralTrace[]>
// [{ traceId, type, causality, impact, timestamp }]

getMetabolicROI(): Promise<MetabolicROI>
// { roi, energy, renderedPixels, telemetry? }

getAllMetrics(options?): Promise<SessionMetrics>
// Batch query — combines performance + console + ROI in one call.

getSessionInfoFast(): Promise<{ id, turnCount, context }>
// Direct Channel only.
```

---

## `AIOSAgentSDK` Health Integration

```ts
sdk.healthCheck(): Promise<HealthCheckResult>
// components array includes { name: 'directChannel', status, operational, errorCount, lastCheck }

sdk.devtools.tryAutoConnect()
// Fire-and-forget called in sdk.send() after ensureDaemon().
```

---

## Daemon Manager Utilities

```ts
import { readHeartbeat, isDaemonAlive, ensureDaemon } from '@/services/bridge/daemon-manager';

readHeartbeat(busRoot: string): HeartbeatData | null
// { pid, timestamp, directChannelPort? }

isDaemonAlive(busRoot: string): boolean
ensureDaemon(busRoot: string): Promise<void>
```

---

## Type Definitions

```ts
interface DryRunReport {
  valid: boolean;
  clipPoints: Array<{ x: number; y: number }>;
  metrics: { estimatedTokenCost: number; visualHeat: number; pixelDensity: number; wouldBeWrites: number };
  summary: string;
}

interface ContextAudit {
  windowPressure: number;      // 0.0–1.0
  reasoningDensity: number;
  tagEntropy?: number;
}

interface NeuralTrace {
  traceId: string; type: string; causality: string; impact: string; timestamp: number;
}

interface MetabolicROI {
  roi: number; energy: number; renderedPixels: number; telemetry?: any;
}

interface SimulationReport {
  snapshot: string; pixelDensity: number; visualHeat: number;
  clipPoints: Array<{ x: number; y: number }>; tokenCost: number;
}

interface DevToolsDirectConfig {
  enabled?: boolean;          // default true
  url?: string;               // auto-detected
  debug?: boolean;            // default false
  requestTimeoutMs?: number;  // default 5000
}

interface HeartbeatData {
  pid: number; timestamp: number; directChannelPort?: number;
}
```
