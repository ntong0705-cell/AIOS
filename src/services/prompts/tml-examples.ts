/**
 * TML (Terminal Markup Language) Examples
 *
 * A collection of example TML patterns and layouts for the AIOS terminal.
 * These examples demonstrate best practices for 30x20 constrained design.
 *
 * Usage: Import these examples to train the LLM on valid TML patterns,
 * or use them as templates for common UI components.
 */

// ==========================================
// 1. Basic Layout Examples
// ==========================================

/**
 * Simple status box - demonstrates basic Box and Text usage
 */
export const EXAMPLE_STATUS_BOX = {
  name: 'Status Box',
  description: 'Simple bordered box with status information',
  tml: `<Box border="single" title="Status">
  <Text color="green">System OK</Text>
  <Text color="gray">All services running</Text>
</Box>`,
  snapshot: `┌─ Status ───────────────────┐
│ System OK                  │
│ All services running       │
│                            │
│                            │
└────────────────────────────┘`,
};

/**
 * Two-column layout - demonstrates Stack with row direction
 */
export const EXAMPLE_TWO_COLUMN = {
  name: 'Two Column Layout',
  description: 'Side-by-side columns using Stack dir="row"',
  tml: `<Box border="double" title="Dashboard">
  <Stack dir="row" gap=1>
    <Box border="single" title="Left">
      <Text>Column 1</Text>
      <Text color="cyan">Data A</Text>
    </Box>
    <Box border="single" title="Right">
      <Text>Column 2</Text>
      <Text color="green">Data B</Text>
    </Box>
  </Stack>
</Box>`,
  snapshot: `╔═ Dashboard ════════════════╗
║┌─ Left ─────┐┌─ Right ────┐║
║│ Column 1   ││ Column 2   │║
║│ Data A     ││ Data B     │║
║│            ││            │║
║└────────────┘└────────────┘║
╚════════════════════════════╝`,
};

/**
 * Menu with references - demonstrates Ref tags for navigation
 */
export const EXAMPLE_MENU_WITH_REFS = {
  name: 'Menu with References',
  description: 'Selectable menu items with reference IDs',
  tml: `<Box border="round" title="Main Menu">
  <Text color="cyan">Select an option:</Text>
  <Ref id="(1)" selectable=true>
    <Text>[1] Terminal</Text>
  </Ref>
  <Ref id="(2)" selectable=true>
    <Text>[2] File Manager</Text>
  </Ref>
  <Ref id="(3)" selectable=true>
    <Text>[3] Settings</Text>
  </Ref>
  <Ref id="(4)" selectable=true>
    <Text>[4] Help</Text>
  </Ref>
  <Text color="gray">Use number keys to select</Text>
</Box>`,
  snapshot: `╭─ Main Menu ────────────────╮
│ Select an option:          │
│ [1] Terminal               │
│ [2] File Manager           │
│ [3] Settings               │
│ [4] Help                   │
│ Use number keys to select  │
╰────────────────────────────╯`,
};

// ==========================================
// 2. Component Pattern Examples
// ==========================================

/**
 * Header bar pattern - common status/header layout
 */
export const EXAMPLE_HEADER_BAR = {
  name: 'Header Bar',
  description: 'Compact header with system info and status',
  tml: `<Stack dir="row">
  <Text color="cyan" bold=true>AIOS v1.0</Text>
  <Text color="green">E:85</Text>
  <Text color="yellow">H:23</Text>
  <Text color="gray">T:12</Text>
</Stack>`,
  snapshot: `AIOS v1.0  E:85  H:23  T:12`,
};

/**
 * Alert/notification box
 */
export const EXAMPLE_ALERT_BOX = {
  name: 'Alert Box',
  description: 'Warning/alert notification with emphasis',
  tml: `<Box border="double" color="red" title="WARNING">
  <Text color="red" bold=true>High Temperature!</Text>
  <Text>System heat exceeds safe levels.</Text>
  <Text color="yellow">Reduce visual density.</Text>
</Box>`,
  snapshot: `╔═ WARNING ══════════════════╗
║ High Temperature!          ║
║ System heat exceeds safe   ║
║ levels.                    ║
║ Reduce visual density.     ║
╚════════════════════════════╝`,
};

/**
 * Input form pattern
 */
export const EXAMPLE_INPUT_FORM = {
  name: 'Input Form',
  description: 'Form with labeled input fields',
  tml: `<Box border="single" title="Login">
  <Text color="cyan">Username:</Text>
  <Input type="text" placeholder="Enter username" focused=true/>
  <Text color="cyan">Password:</Text>
  <Input type="password" placeholder="Enter password"/>
  <Stack dir="row" gap=2>
    <Ref id="[OK]" selectable=true>
      <Text color="green">[OK]</Text>
    </Ref>
    <Ref id="[Cancel]" selectable=true>
      <Text color="gray">[Cancel]</Text>
    </Ref>
  </Stack>
</Box>`,
  snapshot: `┌─ Login ────────────────────┐
│ Username:                  │
│ Enter username             │
│ Password:                  │
│ ********                   │
│ [OK]  [Cancel]             │
└────────────────────────────┘`,
};

/**
 * List selection pattern
 */
export const EXAMPLE_LIST_SELECT = {
  name: 'List Selection',
  description: 'Scrollable list with selection indicator',
  tml: `<Box border="single" title="Files">
  <List selected=1 cols=1>
    <Ref id="(1)" selectable=true><Text> readme.txt</Text></Ref>
    <Ref id="(2)" selectable=true><Text color="cyan">> config.json</Text></Ref>
    <Ref id="(3)" selectable=true><Text>  src/</Text></Ref>
    <Ref id="(4)" selectable=true><Text>  docs/</Text></Ref>
  </List>
  <Text color="gray">4 items, 1 selected</Text>
</Box>`,
  snapshot: `┌─ Files ────────────────────┐
│  readme.txt                │
│ > config.json              │
│   src/                     │
│   docs/                    │
│ 4 items, 1 selected        │
└────────────────────────────┘`,
};

// ==========================================
// 3. Complex Layout Examples
// ==========================================

/**
 * Full dashboard layout - comprehensive example
 */
export const EXAMPLE_FULL_DASHBOARD = {
  name: 'Full Dashboard',
  description: 'Complete dashboard with header, content, and footer',
  tml: `<Box border="double" title="AIOS">
  <Stack dir="row" gap=2>
    <Text color="cyan" bold=true>AIOS</Text>
    <Text color="green">E:85</Text>
    <Text color="yellow">H:23</Text>
  </Stack>
  <Stack dir="row" gap=1>
    <Box border="single" title="System" width=14>
      <Text color="green">CPU: 45%</Text>
      <Text color="cyan">MEM: 60%</Text>
      <Text color="blue">NET: OK</Text>
    </Box>
    <Box border="single" title="Apps" width=14>
      <Ref id="(1)"><Text>[1] Terminal</Text></Ref>
      <Ref id="(2)"><Text>[2] Files</Text></Ref>
      <Ref id="(3)"><Text>[3] Settings</Text></Ref>
    </Box>
  </Stack>
  <Text color="gray">Press number to launch</Text>
</Box>`,
  snapshot: `╔═ AIOS ═════════════════════╗
║ AIOS  E:85  H:23           ║
║┌─ System ───┐┌─ Apps ─────┐║
║│ CPU: 45%   ││ [1] Term   │║
║│ MEM: 60%   ││ [2] Files  │║
║│ NET: OK    ││ [3] Sett   │║
║└────────────┘└────────────┘║
║ Press number to launch     ║
╚════════════════════════════╝`,
};

/**
 * Split pane layout
 */
export const EXAMPLE_SPLIT_PANE = {
  name: 'Split Pane',
  description: 'Vertical split with navigation and content',
  tml: `<Stack dir="row" gap=1>
  <Box border="single" title="Nav" width=10>
    <Ref id="[A]"><Text color="cyan">[A] Home</Text></Ref>
    <Ref id="[B]"><Text>[B] Files</Text></Ref>
    <Ref id="[C]"><Text>[C] Tools</Text></Ref>
  </Box>
  <Box border="single" title="Content" width=18>
    <Text bold=true>Welcome</Text>
    <Text>Select an item from the navigation panel.</Text>
  </Box>
</Stack>`,
  snapshot: `┌─ Nav ──────┐┌─ Content ──────────┐
│ [A] Home   ││ Welcome            │
│ [B] Files  ││ Select an item     │
│ [C] Tools  ││ from the nav.      │
│            ││                    │
│            ││                    │
└────────────┘└────────────────────┘`,
};

/**
 * Progress/status display
 */
export const EXAMPLE_PROGRESS_DISPLAY = {
  name: 'Progress Display',
  description: 'Progress bar with status information',
  tml: `<Box border="single" title="Processing">
  <Text>Task: Downloading update...</Text>
  <Text color="cyan">[████████░░░░░░░░░░░░] 45%</Text>
  <Stack dir="row" gap=2>
    <Text color="gray">ETA: 2m 30s</Text>
    <Text color="gray">Speed: 2.4MB/s</Text>
  </Stack>
  <Ref id="[Cancel]" selectable=true>
    <Text color="red">[Cancel]</Text>
  </Ref>
</Box>`,
  snapshot: `┌─ Processing ───────────────┐
│ Task: Downloading update...│
│ [████████░░░░░░░░░░░░] 45% │
│ ETA: 2m 30s  Speed: 2.4MB/s│
│ [Cancel]                   │
│                            │
└────────────────────────────┘`,
};

// ==========================================
// 4. Edge Case Examples
// ==========================================

/**
 * Compact mode - minimal spacing for dense content
 */
export const EXAMPLE_COMPACT_MODE = {
  name: 'Compact Mode',
  description: 'Minimal spacing for maximum content density',
  tml: `<Box border="none">
  <Stack dir="row" gap=1>
    <Text color="green">OK</Text>
    <Text color="cyan">Term</Text>
    <Text color="yellow">Files</Text>
    <Text color="gray">Sett</Text>
  </Stack>
  <Text>------------------------------</Text>
  <Text color="gray">E:85|H:23|D:45%</Text>
</Box>`,
  snapshot: `OK Term Files Sett
------------------------------
E:85|H:23|D:45%              `,
};

/**
 * Error state display
 */
export const EXAMPLE_ERROR_STATE = {
  name: 'Error State',
  description: 'Error display with diagnostic information',
  tml: `<Box border="double" color="red" title="ERROR">
  <Text color="red" bold=true>Connection Failed</Text>
  <Text>Unable to reach server.</Text>
  <Text color="gray">Code: ECONNREFUSED</Text>
  <Text color="gray">Time: 14:32:01</Text>
  <Stack dir="row" gap=2>
    <Ref id="[Retry]" selectable=true>
      <Text color="green">[Retry]</Text>
    </Ref>
    <Ref id="[Ignore]" selectable=true>
      <Text color="yellow">[Ignore]</Text>
    </Ref>
  </Stack>
</Box>`,
  snapshot: `╔═ ERROR ════════════════════╗
║ Connection Failed          ║
║ Unable to reach server.    ║
║ Code: ECONNREFUSED         ║
║ Time: 14:32:01             ║
║ [Retry]  [Ignore]          ║
╚════════════════════════════╝`,
};

/**
 * Empty/loading state
 */
export const EXAMPLE_LOADING_STATE = {
  name: 'Loading State',
  description: 'Loading indicator with animated spinner',
  tml: `<Box border="round" title="Loading">
  <Text color="cyan">Processing request...</Text>
  <Text>[ ◐ ] Please wait</Text>
  <Text color="gray">This may take a moment</Text>
</Box>`,
  snapshot: `╭─ Loading ──────────────────╮
│ Processing request...      │
│ [ ◐ ] Please wait          │
│ This may take a moment     │
│                            │
╰────────────────────────────╯`,
};

// ==========================================
// 5. Example Collections
// ==========================================

/**
 * All examples as an array
 */
export const ALL_TML_EXAMPLES = [
  EXAMPLE_STATUS_BOX,
  EXAMPLE_TWO_COLUMN,
  EXAMPLE_MENU_WITH_REFS,
  EXAMPLE_HEADER_BAR,
  EXAMPLE_ALERT_BOX,
  EXAMPLE_INPUT_FORM,
  EXAMPLE_LIST_SELECT,
  EXAMPLE_FULL_DASHBOARD,
  EXAMPLE_SPLIT_PANE,
  EXAMPLE_PROGRESS_DISPLAY,
  EXAMPLE_COMPACT_MODE,
  EXAMPLE_ERROR_STATE,
  EXAMPLE_LOADING_STATE,
];

/**
 * Basic examples for quick reference
 */
export const BASIC_EXAMPLES = [
  EXAMPLE_STATUS_BOX,
  EXAMPLE_MENU_WITH_REFS,
  EXAMPLE_HEADER_BAR,
];

/**
 * Layout pattern examples
 */
export const LAYOUT_EXAMPLES = [
  EXAMPLE_TWO_COLUMN,
  EXAMPLE_SPLIT_PANE,
  EXAMPLE_FULL_DASHBOARD,
];

/**
 * Component pattern examples
 */
export const COMPONENT_EXAMPLES = [
  EXAMPLE_ALERT_BOX,
  EXAMPLE_INPUT_FORM,
  EXAMPLE_LIST_SELECT,
  EXAMPLE_PROGRESS_DISPLAY,
];

/**
 * State examples (error, loading, etc.)
 */
export const STATE_EXAMPLES = [
  EXAMPLE_ERROR_STATE,
  EXAMPLE_LOADING_STATE,
  EXAMPLE_COMPACT_MODE,
];

// ==========================================
// 6. Example Utilities
// ==========================================

/**
 * Format an example for inclusion in prompts
 *
 * @param example - The example to format
 * @returns Formatted example string
 */
export function formatExampleForPrompt(example: {
  name: string;
  description: string;
  tml: string;
  snapshot?: string;
}): string {
  let result = `## ${example.name}\n${example.description}\n\nTML:\n\`\`\`xml\n${example.tml}\n\`\`\``;

  if (example.snapshot) {
    result += `\n\nRenders as:\n\`\`\`\n${example.snapshot}\n\`\`\``;
  }

  return result;
}

/**
 * Create a training prompt from examples
 *
 * @param examples - Examples to include
 * @returns Training prompt string
 */
export function createTrainingPrompt(
  examples: typeof ALL_TML_EXAMPLES = ALL_TML_EXAMPLES
): string {
  const formatted = examples.map(formatExampleForPrompt).join('\n\n');

  return `# TML Examples

Learn from these examples of valid TML markup and their rendered output.

${formatted}

---

Use these patterns as reference when designing your own TML layouts.
Remember: All output must fit within 80 columns × 40 rows.`;
}

/**
 * Get examples by category
 *
 * @param category - Category name
 * @returns Array of examples in that category
 */
export function getExamplesByCategory(
  category: 'basic' | 'layout' | 'component' | 'state'
): typeof ALL_TML_EXAMPLES {
  switch (category) {
    case 'basic':
      return BASIC_EXAMPLES;
    case 'layout':
      return LAYOUT_EXAMPLES;
    case 'component':
      return COMPONENT_EXAMPLES;
    case 'state':
      return STATE_EXAMPLES;
    default:
      return ALL_TML_EXAMPLES;
  }
}
