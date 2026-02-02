# Parameter Naming Standards

**Level**: Implementation Guide
**Priority**: Medium
**When to read**: Writing function signatures, defining interfaces, creating Props.

---

## Quick Reference

| Type           | Convention         | Example                         |
| -------------- | ------------------ | ------------------------------- |
| Variables      | camelCase          | `const screenContent = ...`     |
| Constants      | UPPER_SNAKE_CASE   | `const SYSTEM_PROMPT = ...`     |
| Functions      | camelCase          | `function generateContent() {}` |
| Interfaces     | PascalCase         | `interface ScreenResponse {}`   |
| Type Aliases   | PascalCase         | `type MessageRole = ...`        |
| Booleans       | is/has/show prefix | `isLoading`, `hasError`         |
| Event Handlers | handle/on + Action | `handleClick`, `onSubmit`       |
| Arrays         | Plural nouns       | `messages`, `items`             |

---

## Props Interface Pattern

```typescript
// ComponentName + Props
interface DevToolsProps {
  content: string; // Required: simple noun
  messages: ModelMessage[]; // Required: plural for arrays
  isLoading: boolean; // Boolean: is/has prefix
  onRefresh: () => void; // Callback: on + verb
  onSendMessage: (text: string) => void; // Callback with params
}
```

---

## Function Parameters

```typescript
// ✓ Good: Descriptive, camelCase
function generateScreenContent(
  existingMessages?: ModelMessage[]
): Promise<ScreenResponse>;

// ✗ Bad: Abbreviated, unclear
function gen_scrn_cnt(msgs?: Msg[]): Promise<Resp>;
```

---

## Boolean Naming

| Context    | Pattern          | Example                    |
| ---------- | ---------------- | -------------------------- |
| State      | is + Adjective   | `isOpen`, `isVisible`      |
| Loading    | isLoading        | `isLoading`                |
| Existence  | has + Noun       | `hasError`, `hasContent`   |
| Visibility | show/hide + Noun | `showHeader`, `hideFooter` |
| Disabled   | isDisabled       | `isDisabled`               |

---

## Event Handler Naming

| Type              | Pattern         | Example                        |
| ----------------- | --------------- | ------------------------------ |
| Internal handler  | handle + Event  | `handleClick`, `handleSubmit`  |
| External callback | on + Event      | `onChange`, `onRefresh`        |
| Async handler     | handle + Action | `handleGenerate`, `handleSend` |

---

## Anti-patterns

```typescript
// ✗ Single letters (except loop indices)
f(x, y); // Bad
f(latency, size); // Good

// ✗ Hungarian notation
(strName, bIsLoading); // Bad
(name, isLoading); // Good

// ✗ Underscore prefix
_privateVar; // Bad
privateVar; // Good (or use actual private modifier)
```
