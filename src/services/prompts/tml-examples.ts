/**
 * TML (Terminal Markup Language) Examples
 *
 * Updated for PA-TML 3.0 (ACUI - Agent-Centric UI)
 */

/**
 * Basic semantic dashboard
 */
export const EXAMPLE_SEMANTIC_DASHBOARD = {
  name: 'Semantic Dashboard',
  description: 'Clean intent-based dashboard using tokens',
  tml: `<Box w-f h-h border-s c-1 title="AIOS DASHBOARD">
  <Box dir-r gap-2 p-1>
    <Text bold c-2>SYSTEM: ONLINE</Text>
    <Text c-5>ENERGY: 85%</Text>
  </Box>
  <List title="Active Tasks" items="Memory Scan,VFS Indexing,Network Sync" />
  <Box dir-r gap-1 p-1 align-e>
    <Button id="refresh">Refresh</Button>
    <Button id="quit" variant="error">Quit</Button>
  </Box>
</Box>`,
};

/**
 * Semantic input form
 */
export const EXAMPLE_SEMANTIC_FORM = {
  name: 'Semantic Form',
  description: 'Form using semantic components',
  tml: `<Box w-f h-h border-d c-1 title="AUTHENTICATION">
  <Box p-1 gap-1>
    <Text>Please provide credentials:</Text>
    <Input id="user" label="USERNAME" placeholder="root" />
    <Input id="pass" label="PASSWORD" secure="true" />
    <Box dir-r gap-2 align-c p-1>
      <Button id="login">LOGIN</Button>
      <Button id="cancel" c-5>CANCEL</Button>
    </Box>
  </Box>
</Box>`,
};

/**
 * Semantic list selection
 */
export const EXAMPLE_SEMANTIC_LIST = {
  name: 'Semantic List',
  description: 'Interactive list with tokens',
  tml: `<Box w-f border-s title="FILE EXPLORER">
  <List id="files" selected="1">
    <Button id="f1">readme.md</Button>
    <Button id="f2">package.json</Button>
    <Button id="f3">src/</Button>
  </List>
  <Box p-1 border-s c-5>
    <Text>Selected: package.json (1.2KB)</Text>
  </Box>
</Box>`,
};

export const ALL_TML_EXAMPLES = [
  EXAMPLE_SEMANTIC_DASHBOARD,
  EXAMPLE_SEMANTIC_FORM,
  EXAMPLE_SEMANTIC_LIST,
];

/**
 * Format an example for inclusion in prompts
 */
export function formatExampleForPrompt(example: {
  name: string;
  description: string;
  tml: string;
}): string {
  return `## ${example.name}\n${example.description}\n\nTML:\n\`\`\`xml\n${example.tml}\n\`\`\``;
}

/**
 * Create a training prompt from examples
 */
export function createTrainingPrompt(
  examples: typeof ALL_TML_EXAMPLES = ALL_TML_EXAMPLES
): string {
  const formatted = examples.map(formatExampleForPrompt).join('\n\n');

  return `# TML Examples (ACUI Style)

Use these semantic patterns to focus your attention on Intent.

${formatted}

---

Note: Avoid physical coordinate calculation. Use w-f, w-h, c-1..5 tokens.`;
}
