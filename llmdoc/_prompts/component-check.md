# Component Checklist

| **Level** | Tool |
| **Priority** | High |
| **Scope** | Frontend |
| **When to read** | Creating or reviewing components |

---

## Pre-Flight Checklist

Before creating a new component, verify:

```
□ Step 1: 查询现有组件
  npx tsx llmdoc/_tools/query-components.ts --search <关键词>

□ Step 2: 确认无法组装
  - ui/ 组件可以满足? → 直接使用
  - ai-elements/ 可以满足? → 直接使用
  - 组合可以满足? → 组装，不新建

□ Step 3: 检查样式下沉
  - 基础组件定义样式? → ✅
  - 复合组件硬编码颜色/间距? → ❌ 修正

□ Step 4: 命名检查
  - UI primitive: kebab-case (button, alert-dialog)
  - Shared component: PascalCase (TerminalScreen)
  - AI element: kebab-case (message, code-block)
```

---

## Component Selection Priority

| Priority | Source | Command |
|----------|--------|---------|
| 1 | shadcn/ui | `query-components.ts --search <name>` |
| 2 | AI Elements | `query-components.ts --search <name>` |
| 3 | Assembly | Compose in place |
| 4 | New Component | Document why #1-3 failed |

---

## Code Review Checklist

### ❌ Bad Patterns

```tsx
// 硬编码样式
<div className="rounded-lg border border-gray-200 bg-white p-4">

// 过多 props
function MyCard({ title, subtitle, content, footer, onClick, onHover, ...20more }) {}

// 重复造轮子
function MyButton({ onClick, children }) {
  return <button onClick={onClick}>{children}</button>;  // 不用 Button
}
```

### ✅ Good Patterns

```tsx
// 使用基础组件
import { Card } from "@/components/ui/card";
<Card className={className}>...</Card>

// 组装优先
import { Card, Button, Badge } from "@/components/ui/*";
// 在 page.tsx 中组装，不创建新组件

// 单一职责
function FollowButton({ userId }: { userId: string }) {
  // 只处理 follow 逻辑
}
```
