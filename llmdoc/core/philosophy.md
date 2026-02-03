# Core Philosophy

| **Level** | Core Principle |
| **Priority** | Critical |
| **Scope** | Global |

---

## Intent-Content Separation (KQV)

**"Keep the Skeleton Clean, Keep the Flesh Distinct."**

Codebases must be designed to be read by both humans and AI agents. Mixing massive static content with logic creates noise, wastes tokens, and increases hallucination risk.

- **Intent (Key/Query):** Logic, structure, behavior. (e.g., Components, Functions)
- **Content (Value):** Static data, text, configuration. (e.g., Strings, Prompts, Config)

**Mandate:**

1.  **Zero Noise:** Logic files must not contain large static data blocks.
2.  **Dedicated Stores:** Content resides in isolated paths (co-located with consumers or in `content/`).
