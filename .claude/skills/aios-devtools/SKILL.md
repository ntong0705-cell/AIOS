---
name: aios-devtools
description: >-
  AIOS DevTools SDK skill for debugging, profiling, and previewing TML rendering in the AIOS terminal system.
  Use when developers need to: (1) Simulate or preview TML layout with simulateFast/renderFast,
  (2) Inspect AIOS session metrics (windowPressure, reasoningDensity, metabolicROI, neural traces),
  (3) Access the AIOS virtual filesystem via vfsExec (read/write/exec),
  (4) Check SDK health or Direct Channel connectivity,
  (5) Debug TML clipping, energy depletion, or metabolism issues.
  Triggers on: "devtools", "simulateFast", "renderFast", "vfsExec", "TML preview",
  "session inspect", "Direct Channel", "windowPressure", "metabolic", "AIOS debug",
  "agent F12", "dry run", "TML simulate", "health check SDK".
---

# AIOS DevTools SDK

`sdk.devtools` is the "Agent F12" toolkit — two speed tiers plus a diagnostic layer.

## Quick Start

```ts
import { AIOSAgentSDK } from '@/services/bridge/sdk/aios-agent-sdk';

const sdk = new AIOSAgentSDK({ busRoot: 'aios_bus' });

// Direct Channel auto-connects — no manual init needed
const sim = await sdk.devtools.simulateFast('<Box><Text>Hello</Text></Box>');
// => { valid: true, clipPoints: [], latencyMs: 3, metrics: { ... } }

const render = await sdk.devtools.renderFast('<Box><Text>Hello</Text></Box>');
// => { ansi: '...', latencyMs: 1 }
```

## Two Speed Tiers

| Method | Channel | Latency | Fallback |
|--------|---------|---------|----------|
| `simulateFast(tml, opts?)` | Direct | <100ms | auto-degrades to legacy `simulate()` |
| `renderFast(tml, opts?)` | Direct | <50ms | throws (no legacy path) |
| `vfsExec(path, op, data?)` | Direct | <10ms | throws (no legacy path) |
| `simulate(tml)` | LLM | ~45s | — |

All `Fast` methods call `tryAutoConnect()` internally. Port discovery order: `$AIOS_DIRECT_CHANNEL_URL` > heartbeat `directChannelPort`.

## Session Inspection

```ts
const insp = sdk.devtools.inspect('sess_abc');

const perf = await insp.getPerformance();
// => { windowPressure: 0.62, reasoningDensity: 3.1, tagEntropy: 0.45 }

const traces = await insp.getConsole();
// => [{ traceId, type, causality, impact, timestamp }]

const roi = await insp.getMetabolicROI();
// => { roi: 1.8, energy: 42, renderedPixels: 600 }

// Batch (preferred — single round-trip, cached):
const all = await insp.getAllMetrics();
```

## VFS Operations

```ts
const session = await sdk.devtools.vfsExec('/proc/session', 'read');
await sdk.devtools.vfsExec('/env/DEBUG', 'write', 'true');
await sdk.devtools.vfsExec('/sys/cmd', 'exec', { cmd: 'gc', args: ['--force'] });
```

## Health & Diagnostics

```ts
const h = await sdk.healthCheck();
// h.components includes { name: 'directChannel', status: 'healthy' | 'unhealthy' }

sdk.devtools.isDirectChannelConnected(); // boolean
const stats = await sdk.devtools.getDirectChannelStats();
sdk.devtools.getCacheStats();
```

## Key Patterns

1. **Simulate before commit** — always `simulateFast` before sending TML to renderer.
2. **Diagnose clipping** — `getConsole()` to find `TML_CLIP` traces, fix layout, re-simulate.
3. **Pressure guard** — `windowPressure > 0.8` → trigger summarization or context trim.
4. **Batch metrics** — prefer `getAllMetrics()` over individual calls.
5. **Cache control** — `invalidateCache(sessionId)` after mutations; target >70% hit rate.

## Troubleshooting

- **`simulateFast` slow**: check `isDirectChannelConnected()`. If `false`, daemon may not expose `directChannelPort`.
- **`renderFast`/`vfsExec` throws**: no legacy fallback — daemon must run with Direct Channel.
- **`directChannel` unhealthy**: call `tryAutoConnect()` or any `Fast` method to trigger connection.

For full type definitions and extended API, read [references/api-full.md](references/api-full.md).
