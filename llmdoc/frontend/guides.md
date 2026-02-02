# Frontend Guides

**Scope:** Frontend / UI Agents

## Component Development Principles

### 1. Prefer Established Libraries Over Custom Solutions

**Rule:** Before building a custom component, check if a suitable solution exists in the project's dependencies.

**Available Libraries:**
- **shadcn/ui** - Primary UI component library (built on Radix UI)
- **Radix UI** - Headless UI primitives (accessibility, keyboard navigation)
- **Base UI** - Alternative headless primitives
- **Lucide React** - Icon library

**When to use shadcn/ui:**
- Forms (Input, Textarea, Select, Combobox, Label)
- Overlays (Dialog, Alert Dialog, Dropdown Menu)
- Feedback (Badge, Alert)
- Navigation (Button, Switch, Separator)

**When to build custom:**
- Domain-specific components (e.g., `TerminalScreen.tsx`, `DevCard.tsx`)
- Visualizations requiring unique rendering logic
- Components that don't exist in the library ecosystem

**How to add a shadcn component:**
```bash
npx shadcn add button
npx shadcn add dialog
```

### 2. Extending vs. Creating

If a shadcn component is close to what you need:
1. **Extend it** - Wrap the component with additional props/logic
2. **Style override** - Use `className` with `cn()` utility
3. **Create new** - Only when the component doesn't exist

**Example: Extending a Button**
```tsx
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface ActionButtonProps {
  variant?: "default" | "destructive"
  isLoading?: boolean
  children: React.ReactNode
}

export function ActionButton({ isLoading, children, ...props }: ActionButtonProps) {
  return (
    <Button disabled={isLoading} {...props}>
      {isLoading ? <Spinner /> : children}
    </Button>
  )
}
```

## File Naming Conventions

### Component Files

| Location | Naming Convention | Examples |
|----------|------------------|----------|
| `src/components/ui/` | **kebab-case** (shadcn/ui standard) | `button.tsx`, `alert-dialog.tsx`, `dropdown-menu.tsx` |
| `src/components/` | **PascalCase** (custom composite components) | `TerminalScreen.tsx`, `DevCard.tsx` |

**Rule:**
- Base UI primitives from shadcn/ui use **kebab-case** (e.g., `alert-dialog.tsx`)
- Custom domain-specific composite components use **PascalCase** (e.g., `TerminalScreen.tsx`)

## How to Add a New ASCII Screen

1.  **Define Content:**
    *   Create or update a file in `src/lib/data/` (e.g., `src/lib/data/screens.ts`).
    *   Export a constant string: `export const MY_SCREEN = "..."`.
2.  **Compose Intent:**
    *   Import the constant in your page or layout.
    *   Pass it to `<TerminalScreen content={MY_SCREEN} />` (import from `@/components/TerminalScreen`).

## How to Handle Wide Character Exceptions

If a character renders incorrectly (e.g., a new icon is detected as 1-width but renders as 2-width):
1.  **Do not hack the CSS.**
2.  Update the source of truth: `src/lib/char-utils.ts`.
3.  Add the character's Unicode range to the detection logic.
