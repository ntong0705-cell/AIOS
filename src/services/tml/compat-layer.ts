/**
 * TML Backward Compatibility Layer
 *
 * Translates legacy TML tags to new atomic primitives (Box, Text, Slot).
 * This allows existing TML content to work with the new PA-TML (Physical-Atomic TML) system.
 */

// ==========================================
// Legacy Tag Detection
// ==========================================

const LEGACY_TAGS = ['List', 'Input', 'Stack', 'Ref'];

/**
 * Check if TML contains legacy tags that need migration
 */
export function isLegacyTML(tml: string): boolean {
  const tagPattern = new RegExp(`<(${LEGACY_TAGS.join('|')})[\\s/>]`, 'i');
  return tagPattern.test(tml);
}

// ==========================================
// Attribute Extraction Helpers
// ==========================================

/**
 * Extract attribute value from tag string
 */
export function extractAttr(attrs: string, name: string): string | undefined {
  const pattern = new RegExp(`${name}=["']([^"']*)["']`, 'i');
  const match = attrs.match(pattern);
  return match?.[1];
}

/**
 * Extract all attributes as a record
 */
export function extractAllAttrs(attrs: string): Record<string, string> {
  const result: Record<string, string> = {};
  const pattern = /(\w+)=['"]([^'"]*)['"]/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(attrs)) !== null) {
    result[match[1]] = match[2];
  }

  return result;
}

/**
 * Extract items from List items attribute
 */
export function extractItems(attrs: string): string[] {
  const itemsAttr = extractAttr(attrs, 'items');
  if (!itemsAttr) return [];
  return itemsAttr.split(',').map(item => item.trim());
}

/**
 * Parse any legacy tag and return its name and attributes
 * Returns null if the tag cannot be parsed
 */
export function parseLegacyTag(tag: string): { name: string; attrs: string; content: string } | null {
  try {
    // Validate input
    if (!tag || typeof tag !== 'string') {
      return null;
    }

    const trimmed = tag.trim();
    if (!trimmed.startsWith('<')) {
      return null;
    }

    // Self-closing tag: <Input ... />
    const selfCloseMatch = trimmed.match(/^<([A-Z][a-zA-Z]*)\s*([^>]*)\/>$/);
    if (selfCloseMatch) {
      return {
        name: selfCloseMatch[1],
        attrs: selfCloseMatch[2],
        content: ''
      };
    }

    // Opening tag with content: <List ...>...</List>
    // Use non-greedy match for content to handle nested tags correctly
    const openMatch = trimmed.match(/^<([A-Z][a-zA-Z]*)\s*([^>]*)>([\s\S]*?)<\/\1>$/);
    if (openMatch) {
      return {
        name: openMatch[1],
        attrs: openMatch[2],
        content: openMatch[3]
      };
    }

    // Opening tag only (for processing with separate content): <List ...>
    const tagOnlyMatch = trimmed.match(/^<([A-Z][a-zA-Z]*)\s*([^>]*)>$/);
    if (tagOnlyMatch) {
      return {
        name: tagOnlyMatch[1],
        attrs: tagOnlyMatch[2],
        content: ''
      };
    }

    return null;
  } catch (error) {
    // Return null for any parsing errors (malformed input, regex errors, etc.)
    return null;
  }
}

// ==========================================
// Individual Migration Functions
// ==========================================

/**
 * Migrate List tag to Box+Slot+Text combination
 *
 * Legacy: <List items="a,b,c" selected="0" />
 * New: <Box dir="dir-c"><Slot type="click"><Text>...</Text></Slot>...</Box>
 */
export function migrateList(attrs: string, content: string): string {
  const attributes = extractAllAttrs(attrs);
  const items = attributes.items ? attributes.items.split(',').map(i => i.trim()) : [];
  const selectedIndex = parseInt(attributes.selected || '-1', 10);
  const direction = attributes.dir === 'row' ? 'dir-r' : 'dir-c';

  let result = `<Box dir="${direction}"`;

  // Preserve other layout attributes
  if (attributes.gap) result += ` gap="${attributes.gap}"`;
  if (attributes.width) result += ` w="${attributes.width}"`;
  if (attributes.height) result += ` h="${attributes.height}"`;
  if (attributes.border) result += ` border="${attributes.border}"`;
  if (attributes.id) result += ` id="${attributes.id}"`;

  result += '>';

  // Migrate items from attribute
  items.forEach((item, index) => {
    const isSelected = index === selectedIndex;
    const slotType = isSelected ? 'select' : 'click';
    const textColor = isSelected ? 'c-4' : 'c-1'; // c-4 = highlight, c-1 = primary

    result += `<Slot type="${slotType}"`;
    if (attributes.id) result += ` data-parent="${attributes.id}"`;
    result += ` data-index="${index}"`;
    result += '>';
    result += `<Text color="${textColor}">${escapeXml(item)}</Text>`;
    result += '</Slot>';
  });

  // Migrate child content if present
  if (content.trim()) {
    // Parse child nodes and wrap each in a Slot
    const childNodes = parseChildNodes(content);
    childNodes.forEach((node, index) => {
      const itemIndex = items.length + index;
      const isSelected = itemIndex === selectedIndex;
      const slotType = isSelected ? 'select' : 'click';

      result += `<Slot type="${slotType}"`;
      if (attributes.id) result += ` data-parent="${attributes.id}"`;
      result += ` data-index="${itemIndex}"`;
      result += '>';
      result += migrateNode(node);
      result += '</Slot>';
    });
  }

  result += '</Box>';
  return result;
}

/**
 * Migrate Input tag to Slot+Box+Text combination
 *
 * Legacy: <Input placeholder="Enter text" value="test" focused="true" />
 * New: <Slot type="focus"><Box border="single" padding="1" w-f><Text color="c-5">...</Text></Box></Slot>
 */
export function migrateInput(attrs: string): string {
  const attributes = extractAllAttrs(attrs);
  const placeholder = attributes.placeholder || '';
  const value = attributes.value || '';
  const focused = attributes.focused === 'true';
  const label = attributes.label || '';

  const displayText = value || placeholder;
  const textColor = value ? 'c-1' : 'c-5'; // c-5 = placeholder color

  let result = '<Slot type="focus"';
  if (attributes.id) result += ` id="${attributes.id}"`;
  if (attributes.name) result += ` name="${attributes.name}"`;
  result += '>';

  result += '<Box border="single" padding="1" w-f';
  if (focused) result += ' state="focused"';
  result += '>';

  if (label) {
    result += `<Text color="c-3">${escapeXml(label)}: </Text>`;
  }

  result += `<Text color="${textColor}">${escapeXml(displayText)}</Text>`;

  if (focused) {
    result += '<Text color="c-4">_</Text>'; // Cursor
  }

  result += '</Box></Slot>';
  return result;
}

/**
 * Migrate Stack tag to Box
 *
 * Legacy: <Stack dir="row" gap="2">...</Stack>
 * New: <Box dir="dir-r" gap="2">...</Box>
 */
export function migrateStack(attrs: string, content: string): string {
  const attributes = extractAllAttrs(attrs);

  // Map direction
  let dir = 'dir-c'; // default column
  if (attributes.dir === 'row' || attributes.flexDirection === 'row') {
    dir = 'dir-r';
  }

  let result = `<Box dir="${dir}"`;

  // Map other attributes
  if (attributes.gap) result += ` gap="${attributes.gap}"`;
  if (attributes.width) result += ` w="${attributes.width}"`;
  if (attributes.height) result += ` h="${attributes.height}"`;
  if (attributes.border || attributes.borderStyle) {
    result += ` border="${attributes.border || attributes.borderStyle}"`;
  }
  if (attributes.align) result += ` align="${attributes.align}"`;
  if (attributes.id) result += ` id="${attributes.id}"`;
  if (attributes.title) result += ` title="${escapeXml(attributes.title)}"`;

  // Map color attributes to semantic tokens
  if (attributes.fg || attributes.color) {
    const color = attributes.fg || attributes.color;
    result += ` color="${mapLegacyColor(color)}"`;
  }
  if (attributes.bg || attributes.bgColor) {
    result += ` bg="${attributes.bg || attributes.bgColor}"`;
  }

  result += '>';
  result += migrateContent(content);
  result += '</Box>';

  return result;
}

/**
 * Migrate Ref tag to Slot
 *
 * Legacy: <Ref id="@1">...</Ref>
 * New: <Slot id="@1">...</Slot>
 */
export function migrateRef(attrs: string, content: string): string {
  const attributes = extractAllAttrs(attrs);
  const id = attributes.id || '';
  const src = attributes.src || '';

  let result = '<Slot';
  if (id) result += ` id="${id}"`;
  if (src) result += ` src="${escapeXml(src)}"`;

  // Map other attributes
  if (attributes.width) result += ` w="${attributes.width}"`;
  if (attributes.height) result += ` h="${attributes.height}"`;

  result += '>';

  if (content.trim()) {
    result += migrateContent(content);
  } else if (src) {
    // Image placeholder for src-only refs
    const filename = src.split('/').pop() || 'image';
    result += `<Text color="c-5">[IMG: ${escapeXml(filename)}]</Text>`;
  }

  result += '</Slot>';

  return result;
}

// ==========================================
// Content Migration
// ==========================================

/**
 * Migrate a single node (tag or text)
 */
function migrateNode(node: string): string {
  const trimmed = node.trim();
  if (!trimmed) return '';

  // Check if it's a tag
  if (trimmed.startsWith('<')) {
    const parsed = parseLegacyTag(trimmed);
    if (parsed) {
      switch (parsed.name) {
        case 'List':
          return migrateList(parsed.attrs, parsed.content);
        case 'Input':
          return migrateInput(parsed.attrs);
        case 'Stack':
          return migrateStack(parsed.attrs, parsed.content);
        case 'Ref':
          return migrateRef(parsed.attrs, parsed.content);
        default:
          // Unknown tag, pass through but migrate children
          return `<${parsed.name}${parsed.attrs ? ' ' + parsed.attrs : ''}>${migrateContent(parsed.content)}</${parsed.name}>`;
      }
    }
  }

  // It's text, wrap in Text tag
  return `<Text>${escapeXml(trimmed)}</Text>`;
}

/**
 * Migrate content by parsing and converting child nodes
 */
function migrateContent(content: string): string {
  if (!content.trim()) return '';

  const nodes = parseChildNodes(content);
  return nodes.map(node => migrateNode(node)).join('');
}

/**
 * Parse content into child nodes (tags and text)
 */
function parseChildNodes(content: string): string[] {
  const nodes: string[] = [];
  let current = '';
  let depth = 0;
  let inTag = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const nextChar = content[i + 1];

    if (char === '<' && nextChar !== ' ') {
      if (current.trim() && depth === 0) {
        nodes.push(current.trim());
        current = '';
      }
      inTag = true;
    }

    current += char;

    if (inTag) {
      if (char === '>' && !content.substring(i - 2, i).startsWith('="')) {
        // Check if it's a self-closing tag
        if (current.endsWith('/>')) {
          depth = 0;
        } else if (current.startsWith('</')) {
          depth--;
        } else {
          depth++;
        }

        if (depth === 0) {
          nodes.push(current.trim());
          current = '';
          inTag = false;
        }
      }
    }
  }

  if (current.trim()) {
    nodes.push(current.trim());
  }

  return nodes;
}

// ==========================================
// Utility Functions
// ==========================================

/**
 * Escape XML special characters
 */
function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Map legacy color names to semantic color tokens
 */
function mapLegacyColor(color: string): string {
  const colorMap: Record<string, string> = {
    'black': 'c-0',
    'red': 'c-1',
    'green': 'c-2',
    'yellow': 'c-3',
    'blue': 'c-4',
    'magenta': 'c-5',
    'cyan': 'c-6',
    'white': 'c-7',
    'gray': 'c-8',
    'grey': 'c-8',
    'bright-red': 'c-9',
    'bright-green': 'c-10',
    'bright-yellow': 'c-11',
    'bright-blue': 'c-12',
    'bright-magenta': 'c-13',
    'bright-cyan': 'c-14',
    'bright-white': 'c-15',
  };

  return colorMap[color.toLowerCase()] || color;
}

// ==========================================
// Main Migration Function
// ==========================================

/**
 * Migrate legacy TML to new atomic TML format
 *
 * Translates old TML tags (List, Input, Stack, Ref) to new atomic primitives
 * using only Box, Text, and Slot tags with semantic tokens.
 *
 * @param tml - Legacy TML string
 * @returns Migrated TML string using atomic primitives
 *
 * @example
 * ```typescript
 * const legacy = '<List items="a,b,c" selected="0" />';
 * const modern = migrateLegacyTML(legacy);
 * // Result: <Box dir="dir-c"><Slot type="click"><Text color="c-1">a</Text></Slot>...</Box>
 * ```
 */
export function migrateLegacyTML(tml: string): string {
  if (!isLegacyTML(tml)) {
    // Still process to ensure any nested legacy tags are handled
    return migrateContent(tml);
  }

  return migrateContent(tml);
}

// ==========================================
// Batch Migration
// ==========================================

/**
 * Migration result for a single TML document
 */
export interface MigrationResult {
  original: string;
  migrated: string;
  changed: boolean;
  legacyTags: string[];
}

/**
 * Analyze TML for legacy tags without migrating
 */
export function analyzeLegacyTML(tml: string): { hasLegacy: boolean; tags: string[] } {
  const found: string[] = [];

  for (const tag of LEGACY_TAGS) {
    const pattern = new RegExp(`<${tag}[\\s/>]`, 'gi');
    if (pattern.test(tml)) {
      found.push(tag);
    }
  }

  return {
    hasLegacy: found.length > 0,
    tags: found
  };
}

/**
 * Migrate multiple TML documents
 */
export function migrateBatch(tmls: string[]): MigrationResult[] {
  return tmls.map(tml => {
    const analysis = analyzeLegacyTML(tml);
    const migrated = migrateLegacyTML(tml);

    return {
      original: tml,
      migrated,
      changed: analysis.hasLegacy,
      legacyTags: analysis.tags
    };
  });
}
