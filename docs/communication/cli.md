# Communication CLI

## 守护进程

SDK 在 `send()` 时自动启动守护进程（通过心跳检测），通常无需手动启动。如需手动启动：

```bash
npx tsx scripts/aios-enhanced-daemon.ts
```

守护进程通过心跳文件（`aios_bus/.daemon.heartbeat`）暴露存活状态，每秒更新一次。

## AIOS Agent Bridge CLI (Recommended)

SDK 内置了功能完备的 CLI，可直接用于消息投递、状态查询与调试。

### 运行方式
```bash
npx tsx src/services/bridge/sdk/cli.ts [command]
```

### 常用命令

#### 1. 发送消息
```bash
# 发送并等待回执，输出 JSON
aios-cli send "Hello" -w --json

# 持续观察进度流
aios-cli send "Draw a map" -w --stream
```

#### 2. 查询会话
```bash
aios-cli session <sessionId> --history
```

#### 3. 实时流式监控
```bash
aios-cli stream <sessionId>
```

#### 4. F12 调试工具 (Agent F12)
```bash
# 查看认知负载
aios-cli debug audit <sessionId>

# 查看神经链路追踪
aios-cli debug trace <sessionId>

# TML 预演渲染
aios-cli debug dry-run "<Box>...</Box>"
```

## 指定守护进程参数

```bash
npx tsx scripts/aios-enhanced-daemon.ts --bus-root=aios_bus --interval=1000
```

## 手工投递 Mail

向 `aios_bus/inbox/*.mail` 写入 JSON，守护进程处理后在 `aios_bus/outbox/*.receipt` 产出回执。
