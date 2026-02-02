# Core Philosophy

**Level**: Core Principle | **Priority**: Critical | **Scope**: Global

## Intent-Content Separation (KQV)

**"Keep the Skeleton Clean, Keep the Flesh Distinct."**

Codebases must be designed to be read by both humans and AI agents. Mixing massive static content with logic creates noise, wastes tokens, and increases hallucination risk.

- **Intent (Key/Query):** Logic, structure, behavior. (e.g., React Components, Utility Functions)
- **Content (Value):** Static data, text, configuration. (e.g., ASCII strings, Prompts)

**Mandate:**

1.  **Zero Noise:** Logic files must not contain large static data blocks.
2.  **Dedicated Stores:** Content (prompts, static data) resides in isolated paths (e.g., co-located with Server Actions).
