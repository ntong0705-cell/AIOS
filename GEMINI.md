# Project Overview

This is a Next.js project that provides a terminal-like chat interface for interacting with an AI model. The application is built with React and TypeScript, and it uses the Vercel AI SDK to stream responses from an NVIDIA AI model. The UI is built with shadcn/ui and custom components to create a terminal-like experience.

A key feature of this application is the ability to display multiple versions of a message, allowing the user to navigate between different responses from the AI.

## Building and Running

To get the project up and running, follow these steps:

1.  **Install dependencies:**
    ```bash
    npm install
    ```

2.  **Run the development server:**
    ```bash
    npm run dev
    ```

3.  **Build for production:**
    ```bash
    npm run build
    ```

4.  **Start the production server:**
    ```bash
    npm run start
    ```

## Development Conventions

*   **Linting:** The project uses ESLint for code quality. Run `npm run lint` to check for linting errors.
*   **Dependencies:** Unused dependencies can be checked with `npm run knip`.
*   **Styling:** The project uses Tailwind CSS for styling.
*   **Components:** UI components are organized in `src/components`. Reusable, generic components are in `src/components/ui`, and application-specific components are in `src/components/ai-elements`.
*   **API:** The backend API is built with Next.js API routes and is located in `src/app/api`.
*   **Types:** TypeScript is used for static typing.
*   **Documentation & Setup:** Always use Context7 MCP when I need library/API documentation, code generation, setup or configuration steps without me having to explicitly ask.

## AI SDK v6 Migration & Integration Insights

During the migration to AI SDK v6, several critical patterns were identified and fixed:

### 1. Tool UI Handling
*   **Issue:** In v6, `isToolUIPart(part)` no longer provides a direct `toolName` property on the part object.
*   **Fix:** Use the `getToolName(part)` helper function imported from `ai`.
*   **Lesson:** Always check for specialized helper functions in the SDK for property extraction from discriminated unions.

### 2. Multi-Step Execution
*   **Issue:** The `maxSteps` property in `streamText` is deprecated/removed in favor of more explicit control.
*   **Fix:** Use `stopWhen: stepCountIs(N)` to control the maximum number of tool-calling iterations.
*   **Import:** `stepCountIs` must be imported from `ai`.

### 3. Asynchronous Message Conversion
*   **Issue:** `convertToModelMessages(messages)` can be asynchronous (returning a Promise) depending on the message content (e.g., attachments or specialized parts).
*   **Fix:** Always `await convertToModelMessages(messages)` in API routes to ensure history is correctly passed to the agent.
*   **Consequence:** Failing to await results in empty/incorrect message history, leading to context loss for the AI.

### 4. Reliability & Architecture
*   **Host/Guest Separation:** The `AiosHost` maintains the "physical" state (VRAM, metabolic energy), while `GODAgent` handles the logic. This separation allows the AI to "die" (energy = 0) or "evolve" (create tools) without crashing the server.
*   **Metabolic Feedback:** Always handle `usage.totalTokens` as potentially `undefined` (use `|| 0`) when updating system state in `onStepFinish` to prevent runtime type errors.