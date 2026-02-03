# AI Integration

| **Level** | Domain |
| **Priority** | High |
| **Scope** | Backend |
| **When to read** | Modifying AI model, prompts, or streaming behavior |

---

## Architecture

| Component | Location | Purpose |
|-----------|----------|---------|
| API Route | `src/app/api/chat/route.ts` | HTTP endpoint + streaming |
| AI SDK | Vercel AI SDK | Streaming utilities |
| Provider | NVIDIA API | Model inference |

---

## Configuration

**Provider:** NVIDIA (`integrate.api.nvidia.com`)

**Model:** Minimax M2.1

**Required environment variable:**
```
NVIDIA_API_KEY=your_api_key_here
```

---

## Modifying AI Behavior

| Task | Location | Notes |
|------|----------|-------|
| Change model | `src/app/api/chat/route.ts` | Update model identifier |
| Modify system prompt | `src/app/api/chat/route.ts` | Update messages array |
| Change streaming | `src/app/api/chat/route.ts` | Vercel AI SDK options |

---

## Dependencies

```json
{
  "ai": "^4.x",
  "@ai-sdk/openai": "^1.x"
}
```

Note: Uses compatible SDK with NVIDIA's OpenAI-compatible endpoint.
