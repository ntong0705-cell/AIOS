# Direct Channel

Direct Channel 是 AIOS 的开发者快速通道，通过 WebSocket 直接连接到本地守护进程，绕过 LLM 链路的漫长等待。

## 自动连接

SDK 在调用 `simulateFast` / `renderFast` / `vfsExec` 时自动发现并连接 Direct Channel，无需手动初始化：

1. 检查环境变量 `AIOS_DIRECT_CHANNEL_URL`
2. 读取 daemon heartbeat 文件（`aios_bus/.daemon.heartbeat`）中的 `directChannelPort`
3. 连接 `ws://localhost:<port>`

如仍需手动控制，可调用：

```ts
await sdk.devtools.initializeDirectChannel(); // 自动发现端口
await sdk.devtools.initializeDirectChannel('ws://localhost:9999'); // 指定地址
```

## 核心能力

### 1. 极致性能
- **Simulate**: <100ms (传统路径 45s+)
- **Render**: <50ms
- **VFS**: <10ms

### 2. 虚拟文件系统 (VFS)
通过 `vfsExec` 直接访问 AIOS 内部状态：
- `read`: 读取 `/proc/session`, `/sys/debug/...`
- `write`: 实时修改环境变量或热更新代码
- `exec`: 触发系统级命令

### 3. 监控自检
```ts
const stats = await sdk.devtools.getDirectChannelStats();
console.log('Avg Latency:', stats.stats.averageLatencyMs);
```

## 优雅降级

| 方法 | Direct Channel 可用 | Direct Channel 不可用 |
|------|--------------------|-----------------------|
| `simulateFast` | WebSocket 直连 (<100ms) | 自动回退 legacy `simulate()` (30-60s) |
| `renderFast` | WebSocket 直连 (<50ms) | 抛出明确错误（无 legacy 回退） |
| `vfsExec` | WebSocket 直连 (<10ms) | 抛出明确错误（无 legacy 回退） |

## Daemon 端口广播

daemon 启动时自动分配随机端口并写入 heartbeat：

```json
{"pid": 12345, "timestamp": 1770739902005, "directChannelPort": 65227}
```

SDK 通过 `readHeartbeat(busRoot)` 读取此端口，实现零配置自动发现。
