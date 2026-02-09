# AIOS Communication SDK

AIOS Agent 通信 SDK 提供简单、可靠的异步消息交互能力，支持多种通知机制和灵活的等待策略。

## 快速开始

### 安装与配置

```bash
# 确保环境变量已配置
cat .env.local
SILICONFLOW_API_KEY=your_key
AIOS_BASE_URL=https://api.siliconflow.cn/v1
AIOS_MODEL=Pro/zai-org/GLM-4.7
```

**注意**: SDK 支持多种 API Key 环境变量，优先级为：
1. `SILICONFLOW_API_KEY` (推荐)
2. `OPENAI_API_KEY`
3. `NVIDIA_API_KEY`

### 启动守护进程

在使用 SDK 之前，确保增强守护进程正在运行：

```bash
# 启动守护进程
npx tsx scripts/aios-enhanced-daemon.ts

# 或使用自定义配置
npx tsx scripts/aios-enhanced-daemon.ts --bus-root=aios_bus --interval=1000
```

### 基础用法

```typescript
import { AIOSAgentSDK } from '@/aios/agent-bridge/sdk';

// 创建 SDK 实例（推荐方式）
const sdk = new AIOSAgentSDK({
  busRoot: 'aios_bus',           // 总线根目录
  notifierType: 'filesystem',    // 使用文件系统通知（最可靠）
  timeout: 60000                 // 默认超时时间
});

try {
  // 发送消息并等待完成
  const result = await sdk.send('Draw a box with HELLO', {
    waitForCompletion: true,
    onProgress: (status) => console.log(status) // queued → processing → completed
  });

  console.log(result.receipt.snapshot); // ASCII 预览
} finally {
  // 必须清理资源
  sdk.dispose();
}
```

### 使用 `await using` 自动清理（推荐）

```typescript
// 使用 Symbol.asyncDispose 自动清理资源
await using sdk = new AIOSAgentSDK({
  busRoot: 'aios_bus',
  notifierType: 'filesystem'
});

const result = await sdk.send('Hello AIOS', {
  waitForCompletion: true
});
// sdk 会在超出作用域时自动调用 dispose()
```

## 核心概念

### 通信流程

```
┌─────────────┐     write mail      ┌─────────────┐
│  Agent/SDK  │ ──────────────────▶ │  aios_bus/  │
│             │                     │   inbox/    │
│             │ ◀────────────────── │             │
│             │   notify / poll     │  callbacks/ │
│             │                     │   outbox/   │
└─────────────┘                     └─────────────┘
                                          │
                                          ▼
                                    ┌─────────────┐
                                    │   Daemon    │
                                    │  (Courier)  │
                                    └─────────────┘
```

### 关键术语

| 术语 | 说明 |
|------|------|
| **Mail** | 发送给 AIOS 的消息单元，包含 id、sessionId、message |
| **Receipt** | AIOS 处理完成后的回执，包含 snapshot、content、success |
| **Session** | 持久化的对话上下文，通过 sessionId 关联多轮交互 |
| **Notifier** | 通知机制，支持 filesystem / websocket / http-callback |

## SDK API 参考

### AIOSAgentSDK

#### 构造函数

```typescript
new AIOSAgentSDK(config?: SDKConfig)
```

**SDKConfig:**

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `busRoot` | `string` | `'aios_bus'` | 总线根目录路径 |
| `timeout` | `number` | `60000` | 默认超时时间（毫秒） |
| `notifierType` | `'filesystem' \| 'websocket' \| 'auto'` | `'auto'` | 通知机制类型（推荐 `filesystem`） |
| `websocketUrl` | `string` | `'ws://localhost:8080'` | WebSocket 服务器地址 |
| `debug` | `boolean` | `false` | 启用调试日志（显示详细错误信息） |

**重要提示**:
- `notifierType: 'filesystem'` 最可靠，无需守护进程运行
- `notifierType: 'auto'` 会尝试 WebSocket，失败自动回退到 filesystem
- `notifierType: 'websocket'` 需要确保守护进程已启动

#### send(message, options)

发送消息到 AIOS。

```typescript
async send(
  message: string,
  options?: SendOptions
): Promise<SendResult>
```

**SendOptions:**

| 参数 | 类型 | 说明 |
|------|------|------|
| `sessionId` | `string` | 会话 ID，不指定则创建新会话 |
| `waitForCompletion` | `boolean` | 是否等待处理完成 |
| `timeout` | `number` | 超时时间（毫秒） |
| `onProgress` | `(status) => void` | 进度回调函数 |

**SendResult:**

```typescript
{
  mailId: string;           // 邮件唯一标识
  sessionId: string;        // 会话标识
  timestamp: number;        // 发送时间戳
  status: 'queued' | 'processing' | 'completed' | 'failed';
  receipt?: Receipt;        // 处理回执（等待完成时）
}
```

**使用示例:**

```typescript
// Fire-and-forget 模式
const { mailId, sessionId } = await sdk.send('task', {
  waitForCompletion: false
});

// 阻塞等待模式
const result = await sdk.send('task', {
  waitForCompletion: true,
  timeout: 30000,
  onProgress: (status) => {
    console.log(`Status: ${status}`);
    // queued → processing → completed/failed
  }
});
```

#### healthCheck()

检查 SDK 和守护进程的健康状态。

```typescript
async healthCheck(): Promise<{
  daemonRunning: boolean;
  notifierReady: boolean;
  websocketConnected?: boolean;
  outboxWritable: boolean;
  config: SDKConfig;
}>
```

**使用场景:**
- 应用启动时检查环境
- 发送消息前验证守护进程状态

```typescript
const health = await sdk.healthCheck();
if (!health.daemonRunning) {
  console.warn('守护进程可能未运行，但 SDK 仍可工作');
}
if (!health.outboxWritable) {
  throw new Error('aios_bus/outbox 目录不可写');
}
```

#### waitForReceipt(mailId, timeout)

等待指定邮件的处理回执。

```typescript
async waitForReceipt(
  mailId: string,
  timeout?: number
): Promise<Receipt>
```

**使用场景:**
- 之前使用 `waitForCompletion: false` 发送
- 需要稍后获取结果

```typescript
// 先发送
const { mailId } = await sdk.send('task', { waitForCompletion: false });

// 做其他工作...

// 稍后等待结果
const receipt = await sdk.waitForReceipt(mailId, 60000);
```

#### getSession(sessionId)

获取会话信息。

```typescript
async getSession(sessionId: string): Promise<ISession | undefined>
```

**返回值:**
- `ISession` - 会话对象，包含历史记录、UI 状态等
- `undefined` - 会话不存在

```typescript
const session = await sdk.getSession('sess_abc123');
console.log(session.history);  // 对话历史
console.log(session.ui);       // UI 状态
```

#### streamSession(sessionId)

流式接收会话更新（高级功能）。

```typescript
async *streamSession(sessionId: string): AsyncGenerator<Receipt>
```

```typescript
for await (const receipt of sdk.streamSession('sess_abc123')) {
  console.log(receipt.snapshot); // 实时更新
}
```

#### dispose()

清理资源，关闭连接。

```typescript
sdk.dispose();
```

## CLI 工具

### 安装

```bash
# 通过 npx 直接使用
npx tsx scripts/aios-cli.ts --help
```

### 命令

#### send

发送消息到 AIOS。

```bash
aios-cli send <message> [options]
```

**选项:**

| 选项 | 说明 |
|------|------|
| `-s, --session <id>` | 指定会话 ID |
| `-w, --wait` | 等待处理完成 |
| `-t, --timeout <ms>` | 超时时间 |
| `--stream` | 显示进度流 |
| `--json` | JSON 格式输出 |

**示例:**

```bash
# Fire-and-forget
aios-cli send "Draw a box"

# 等待完成
aios-cli send "Draw a box" --wait --stream

# 指定会话
aios-cli send "Continue" --session sess_abc123 --wait
```

#### wait

等待指定邮件完成。

```bash
aios-cli wait <mailId> [options]
```

**示例:**

```bash
aios-cli wait 73d616ed-ceed-4a71-8cb9-5037ab860694 --timeout 60000
```

#### session

查看会话信息。

```bash
aios-cli session <sessionId> [options]
```

**选项:**

| 选项 | 说明 |
|------|------|
| `-h, --history` | 显示对话历史 |

**示例:**

```bash
aios-cli session sess_abc123 --history
```

## 通知机制

SDK 支持三种通知机制，按优先级自动选择：

### 1. WebSocket（实时）

- **适用场景:** 需要实时通知，长连接可用
- **优点:** 低延迟，即时推送
- **缺点:** 需要 WebSocket 服务器

```typescript
const sdk = new AIOSAgentSDK({
  notifierType: 'websocket',
  websocketUrl: 'ws://localhost:8080'
});
```

### 2. FileSystem（可靠）

- **适用场景:** 通用场景，最可靠
- **优点:** 无依赖，持久化
- **缺点:** 轻微延迟（文件 IO）

```typescript
const sdk = new AIOSAgentSDK({
  notifierType: 'filesystem' // 默认
});
```

### 3. Auto（自动选择）

- **策略:** 优先 WebSocket，失败 fallback 到 FileSystem
- **注意:** 连接失败时会输出错误信息（非 debug 模式下为简洁提示）

```typescript
const sdk = new AIOSAgentSDK({
  notifierType: 'auto' // 默认
});
// 输出: [WebSocketClientNotifier] WebSocket connection failed, falling back to filesystem polling
```

### 选择建议

| 场景 | 推荐类型 | 原因 |
|------|----------|------|
| 开发/测试 | `filesystem` | 无依赖，最可靠，无错误信息干扰 |
| 生产环境 | `auto` | 自动选择最佳方式 |
| 实时应用 | `websocket` | 低延迟，但需要确保守护进程运行 |

## 守护进程

### 启动增强守护进程

```bash
# 默认配置
npx tsx scripts/aios-enhanced-daemon.ts

# 自定义配置
npx tsx scripts/aios-enhanced-daemon.ts \
  --bus-root=aios_bus \
  --interval=1000
```

### 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `AIOS_BUS_ROOT` | 总线根目录 | `aios_bus` |
| `AIOS_INTERVAL` | 轮询间隔（毫秒） | `1000` |
| `SILICONFLOW_API_KEY` | API 密钥 | - |

## 高级用法

### 多会话管理

```typescript
const sdk = new AIOSAgentSDK();

// 会话 A
const resultA = await sdk.send('Task A', {
  sessionId: 'session_a',
  waitForCompletion: true
});

// 会话 B（并行）
const resultB = await sdk.send('Task B', {
  sessionId: 'session_b',
  waitForCompletion: true
});
```

### 错误处理

SDK 提供了专门的错误类型，建议使用类型守卫进行精确处理：

```typescript
import {
  AIOSAgentTimeoutError,
  AIOSAgentNetworkError,
  AIOSAgentProcessingError,
  isAIOSAgentError
} from '@/aios/agent-bridge/sdk';

try {
  const result = await sdk.send('task', {
    waitForCompletion: true,
    timeout: 30000
  });

  // 检查 AIOS 处理是否成功
  if (!result.receipt?.success) {
    console.error('AIOS 处理失败:', result.receipt?.error);
  }
} catch (error) {
  if (error instanceof AIOSAgentTimeoutError) {
    console.error('请求超时:', error.mailId, '等待时间:', error.timeoutMs);
  } else if (error instanceof AIOSAgentNetworkError) {
    console.error('网络错误:', error.message);
    console.error('原始错误:', error.cause);
  } else if (error instanceof AIOSAgentProcessingError) {
    console.error('AIOS 处理错误:', error.message);
    console.error('Mail ID:', error.mailId);
  } else {
    console.error('未知错误:', error);
  }
}
```

**重要提示**: 捕获异常后仍需要检查 `result.receipt?.success`，因为 AIOS 内部错误不会抛出异常，而是通过 receipt 返回。

### 自定义通知处理

```typescript
import { FileSystemNotifier } from '@/aios/agent-bridge/notifiers';

const notifier = new FileSystemNotifier('aios_bus/callbacks');
await notifier.initialize({});

// 订阅特定邮件
const unsubscribe = notifier.subscribe('mail-id', (event) => {
  if (event.type === 'receipt_ready') {
    console.log('Received:', event.receipt);
  }
});

// 稍后取消订阅
unsubscribe();
```

## 架构说明

### 模块关系

```
aios/agent-bridge/
├── sdk/
│   ├── AIOSAgentSDK.ts      # 主 SDK 类
│   ├── cli.ts               # CLI 实现
│   └── index.ts             # 导出
├── notifiers/
│   ├── base.ts              # INotifier 接口
│   ├── filesystem.ts        # 文件系统通知
│   ├── websocket.ts         # WebSocket 服务端
│   ├── websocket-client.ts  # WebSocket 客户端
│   ├── http-callback.ts     # HTTP 回调
│   └── index.ts             # 统一导出
├── EnhancedCourier.ts       # 增强信使
└── types.ts                 # 类型定义
```

### 数据流

```
Agent/SDK ──write──▶ inbox/ ──▶ EnhancedCourier ──▶ AIOS Kernel
     ▲                                              │
     └──────────── notify ──────────────────────────┘
                    (filesystem / websocket / http)
```

## 故障排除

### 常见问题

**Q: SDK 连接超时**
- 检查守护进程是否运行: `ps aux | grep aios-enhanced-daemon`
- 检查 bus 目录权限: `ls -la aios_bus/`
- 使用 `healthCheck()` 方法诊断问题

**Q: WebSocket 连接失败**
- 正常现象，SDK 会自动回退到 filesystem 模式
- 如需避免错误信息，直接使用 `notifierType: 'filesystem'`
- 检查守护进程是否启用了 WebSocket: 查看启动日志中的端口

**Q: 邮件被标记为 corrupt**
- 检查 JSON 格式: 确保 timestamp 是数字，不是字符串
- 检查 mail 文件格式: 必须是有效的 JSON
- 查看日志: `ls aios_bus/logs/corrupt_*.mail`

**Q: 资源泄漏警告**
- 确保调用 `sdk.dispose()` 或使用 `await using`
- 在应用退出前清理所有 SDK 实例

### 调试模式

```typescript
const sdk = new AIOSAgentSDK({ debug: true });
// 查看详细日志输出，包括:
// - WebSocket 连接详情
// - 文件系统操作
// - 通知事件
```

### 诊断脚本

```typescript
import { AIOSAgentSDK } from '@/aios/agent-bridge/sdk';

async function diagnose() {
  const sdk = new AIOSAgentSDK({ debug: true });

  // 1. 检查健康状态
  const health = await sdk.healthCheck();
  console.log('健康状态:', health);

  // 2. 发送测试消息
  try {
    const result = await sdk.send('Test message', {
      waitForCompletion: true,
      timeout: 10000
    });
    console.log('测试成功:', result.status);
  } catch (error) {
    console.error('测试失败:', error);
  }

  sdk.dispose();
}

diagnose();
```

## 迁移指南

### 从旧版文件 API 迁移

**旧代码:**
```typescript
// 手动写文件
fs.writeFileSync('aios_bus/inbox/1.mail', JSON.stringify({...}));
// 轮询等待
while (!fs.existsSync('aios_bus/outbox/1.receipt')) {
  await sleep(500);
}
```

**新代码:**
```typescript
const sdk = new AIOSAgentSDK();
const result = await sdk.send('message', { waitForCompletion: true });
// 自动处理所有细节
```

### 向后兼容

- 文件系统 API 完全保留
- 旧版守护进程仍可正常使用
- 混合使用无冲突

## 最佳实践总结

### 给其他 Agent 的建议

1. **始终使用 `filesystem` notifier 进行开发和测试**
   - 最可靠，无依赖
   - 不会因为 WebSocket 错误信息干扰输出
   - 无需确保守护进程运行

2. **使用 `await using` 自动清理资源**
   ```typescript
   await using sdk = new AIOSAgentSDK({ ... });
   // 自动调用 dispose()
   ```

3. **错误处理要区分异常和 receipt 失败**
   ```typescript
   try {
     const result = await sdk.send(msg, { waitForCompletion: true });
     // 检查 AIOS 内部错误
     if (!result.receipt?.success) {
       console.error('AIOS 处理失败:', result.receipt?.error);
     }
   } catch (error) {
     // 处理 SDK/网络错误
     if (error instanceof AIOSAgentTimeoutError) { ... }
   }
   ```

4. **应用启动时检查健康状态**
   ```typescript
   const health = await sdk.healthCheck();
   if (!health.outboxWritable) {
     throw new Error('AIOS bus 目录不可写');
   }
   ```

5. **多会话管理保存 sessionId**
   ```typescript
   const result = await sdk.send('First message');
   const sessionId = result.sessionId; // 保存此 ID

   // 后续使用相同 session
   await sdk.send('Follow up', { sessionId });
   ```

### 常见陷阱

| 陷阱 | 后果 | 解决方案 |
|------|------|----------|
| 忘记调用 `dispose()` | 资源泄漏 | 使用 `await using` 或 `try/finally` |
| 只捕获异常不检查 `receipt.success` | 漏掉 AIOS 内部错误 | 同时检查两者 |
| 使用 `auto` notifier 被 WebSocket 错误干扰 | 输出混乱 | 开发时用 `filesystem` |
| 手动写 mail 文件格式错误 | 邮件被标记为 corrupt | 使用 SDK 自动处理 |
| 假设守护进程一定运行 | 消息处理延迟 | 使用 `healthCheck()` 检查 |

## 版本历史

| 版本 | 日期 | 变更 |
|------|------|------|
| 2.0 | 2026-02 | 引入 SDK、CLI、通知机制、错误类型、健康检查 |
| 1.0 | 2026-01 | 基础文件系统通信 |
