# Task Router Prompt

| **Level** | Tool |
| **Priority** | High |
| **Scope** | LLMDoc |
| **When to read** | Deciding which tool to use |

---

## Decision Matrix

| If user says... | Then use... | Args |
|-----------------|-------------|------|
| "需要组件" / "add component" / "UI 元素" | `query-components.ts` | `--search <keyword>` |
| "怎么写 API" / "add endpoint" / "路由" | `query-api.ts` | `--list` or `--route <path>` |
| "理解代码" / "这个文件做什么" / "explain" | `codegen-pseudo.ts` | `<file-path>` |
| "有哪些组件" / "list components" | `query-components.ts` | `--list` |
| "Button 怎么用" / "component details" | `query-components.ts` | `--info <name>` |

---

## Quick Decision Tree

```
用户需要组件信息?
  ├─ 是 → query-components.ts
  │       ├─ 搜索: --search <关键词>
  │       ├─ 列表: --list
  │       └─ 详情: --info <组件名>
  │
  └─ 否 → 用户需要 API 信息?
          ├─ 是 → query-api.ts
          │       ├─ 列表: --list
          │       └─ 详情: --route <路径>
          │
          └─ 否 → 用户需要理解代码?
                  ├─ 是 → codegen-pseudo.ts <文件路径>
                  └─ 否 → 直接阅读代码
```

---

## Output Format

When routing, respond with:

```json
{
  "tool": "query-components|query-api|codegen-pseudo",
  "args": ["..."],
  "reason": "为什么选这个工具"
}
```

---

## Examples

**Input**: "我需要添加一个对话框"

**Output**:
```json
{
  "tool": "query-components",
  "args": ["--search", "dialog"],
  "reason": "用户需要 dialog 组件，先查询现有组件"
}
```

**Input**: "API 路由怎么写？"

**Output**:
```json
{
  "tool": "query-api",
  "args": ["--list"],
  "reason": "用户询问 API 路由，列出所有路由作为参考"
}
```

**Input**: "解释 button.tsx"

**Output**:
```json
{
  "tool": "codegen-pseudo",
  "args": ["src/components/ui/button.tsx"],
  "reason": "用户需要理解代码，生成伪代码摘要"
}
```
