# Direct Channel

Direct Channel 通过 WebSocket 直连本地能力，绕过慢速链路。

## 初始化

```ts
await sdk.devtools.initializeDirectChannel({ port: 8081 });
```

## 能力

- `simulateFast(tml, options?)`
- `renderFast(tml, options?)`
- `vfsExec(path, cmd, args?)`

## 延迟预期

- 快速链路：通常 <100ms
- legacy 回退：可能到秒级或更高
