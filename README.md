# AIOS (AI Operating System)

AIOS is a specialized terminal-based AI Operating System built with a 30x20 ASCII grid interface. It combines the deterministic rendering of a CLI with the advanced reasoning capabilities of a LangGraph-driven kernel.

## 🏗 System Architecture

### 1. Kernel (The "Brain")
Located in `src/aios/kernel`, the kernel manages the OS state using **LangGraph**.
- **Reasoning Node**: Performs "Spatial CoT" (Chain of Thought), planning the layout within the 30x20 budget.
- **Generation Node**: Produces a `ScreenDefinition` JSON based on the reasoning plan.
- **State Hydration**: Support for stateless environments (Web) by reconstructing session state from message history.

### 2. Renderer (The "Display")
Located in `src/aios/renderer`, this is a deterministic ASCII engine.
- **Strict 30x20 Grid**: Every screen is exactly 30 columns by 20 rows.
- **CJK Support**: Correctly handles double-width characters (Chinese/Japanese/Korean) and Emojis using `string-width`.
- **Absolute Constraints**: A custom layout system that ensures nested components never overflow their parent's bounds.
- **Atomic Components**: Includes `box` (with multiple border styles), `text`, `input`, `select`, and `divider`.

### 3. Protocol (The "Language")
Located in `src/aios/protocol/schema.ts`.
- **Zod Validation**: All communication between the kernel and the renderer is strictly typed and validated via Zod schemas.
- **UserAction**: Standardized events for keypresses and navigation.

### 4. Bridge (The "I/O")
- **CLI Bridge**: `src/aios/bridge` handles raw ANSI output and keyboard input mapping for local terminal use.
- **Web Bridge**: `src/app/api/aios` provides a serverless API that wraps the kernel for the Next.js frontend.

---

## 🚀 Quick Start

### 1. Environment Setup
Create a `.env` file based on `.env.example`:
```env
OPENAI_API_KEY=your_key
AIOS_BASE_URL=https://api.siliconflow.cn/v1
AIOS_MODEL=Pro/zai-org/GLM-4.7
```

### 2. Run the Web Interface
```bash
npm install
npm run dev
```
Visit `http://localhost:3000/aios` to access the AIOS Web Terminal.

### 3. Build for Production
```bash
npm run build
npm run start
```

## 🛠 Development
- **Formatting**: `npm run format` (Prettier + Tailwind Plugin)
- **Linting**: `npm run lint`
- **Architecture Docs**: See `docs/specs/` for detailed design logs.