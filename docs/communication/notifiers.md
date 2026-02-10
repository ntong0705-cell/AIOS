# Communication Notifiers

## 类型

- `filesystem`: 最稳定；基于文件轮询/监听通知。
- `websocket`: 低延迟；需 WebSocket 服务可用。
- `auto`: 先尝试 websocket，失败回退 filesystem。

## 说明

- `http-callback` 可能在总线/守护进程层使用，但 SDK 对外主接口以 `filesystem | websocket | auto` 为主。
- 选择 `filesystem` 不代表可脱离守护进程执行任务；守护进程仍负责 Mail -> Receipt 流转。
