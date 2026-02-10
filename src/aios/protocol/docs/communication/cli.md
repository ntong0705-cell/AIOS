# Communication CLI

## 启动守护进程

```bash
npx tsx scripts/aios-enhanced-daemon.ts
```

## 指定参数

```bash
npx tsx scripts/aios-enhanced-daemon.ts --bus-root=aios_bus --interval=1000
```

## 手工投递 Mail

向 `aios_bus/inbox/*.mail` 写入 JSON，守护进程处理后在 `aios_bus/outbox/*.receipt` 产出回执。
