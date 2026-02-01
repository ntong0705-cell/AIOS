# Project Constitution

## Core Philosophy: Intent-Content Separation (The KQV Pattern)

**"Keep the Skeleton Clean, Keep the Flesh Distinct."**

Our primary architectural mandate is the strict separation of **Intent (Logic/Structure)** from **Content (Data/Text)**.

### 1. The Principle
Codebases must be designed to be read by both humans and AI agents. Mixing massive static content with logic creates noise, wastes cognitive resources (tokens), and increases the risk of hallucinations or errors during maintenance.

*   **Intent (Key/Query):** The concise logic that defines *how* the system behaves.
*   **Content (Value):** The verbose data that defines *what* the system displays.

### 2. The Mandate
*   **Zero Noise in Logic:** Logic files (components, hooks, controllers) must never contain large blocks of static text, ASCII art, prompts, or configuration data.
*   **Dedicated Data Stores:** All substantial content must reside in isolated data files.
*   **Token Efficiency:** We optimize for AI context windows. An agent should be able to read the entire application logic without being forced to process the UI's text content.

### 3. Application
When writing code, always ask: **"Is this 'how it works' (Intent) or 'what it says' (Content)?"**
*   If it's *how*, it goes in the application core.
*   If it's *what*, it must be extracted.