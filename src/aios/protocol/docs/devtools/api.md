# DevTools API

## `inspect(sessionId)`

返回 inspector，常用方法：
- `getPerformance()`
- `getConsole()`
- `getMetabolicROI()`
- `getAllMetrics()`

## 模拟与渲染

- `simulateFast(tml, options?)`: 推荐
- `simulate(tml, options?)`: legacy fallback
- `renderFast(tml, options?)`

## 通道与缓存

- `initializeDirectChannel(config?)`
- `getCacheStats()`
- `invalidateCache(sessionId?)`

## 健康检查

- `sdk.healthCheck()`
- `sdk.onHealthEvent(event, handler)`
