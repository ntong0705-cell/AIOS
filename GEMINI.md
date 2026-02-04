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