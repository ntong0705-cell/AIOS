# Backend API Guide

| **Level** | Domain |
| **Priority** | High |
| **Scope** | Backend |
| **When to read** | Adding or modifying API routes |

---

## API Structure

**Framework:** Next.js App Router API routes

**Location:** `src/app/api/`

| Route | File | Purpose |
|-------|------|---------|
| `/api/chat` | `src/app/api/chat/route.ts` | AI chat streaming endpoint |

---

## Adding New Endpoints

1. Create directory: `src/app/api/<endpoint>/route.ts`
2. Export HTTP method handlers:

```typescript
// ✅ Good: Standard pattern
export async function GET(request: Request) {
  // Handler logic
}

export async function POST(request: Request) {
  // Handler logic
}
```

---

## Chat API

**Where:** `src/app/api/chat/route.ts`

**Purpose:** Stream AI responses from NVIDIA API

**Key details:**
- Uses Vercel AI SDK for streaming
- Calls NVIDIA `integrate.api.nvidia.com`
- Model: Minimax M2.1

**Environment variable:**
```
NVIDIA_API_KEY=your_api_key_here
```

---

## Error Handling

| Strategy | Use when |
|----------|----------|
| Fail-fast | Invalid input, auth failures |
| Graceful | External API errors, network issues |

**Pattern:**
```typescript
// ✅ Good: Clear error response
if (!valid) {
  return new Response('Invalid input', { status: 400 });
}
```
