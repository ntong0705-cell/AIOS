/**
 * Determines if a character should occupy 2 grid cells in a monospace terminal environment.
 * Based on Unicode East Asian Width (EAW) properties.
 */
export function isWideChar(char: string): boolean {
  if (!char) return false;

  const code = char.codePointAt(0);
  if (!code) return false;

  // 1. Standard ASCII and Latin-1 Supplement are always narrow
  if (code <= 0xff) return false;

  // 2. Wide Character Ranges
  return (
    // CJK Unified Ideographs (e.g., 中, 文, 日)
    (code >= 0x4e00 && code <= 0x9fff) ||
    // CJK Compatibility Ideographs (e.g., 﨑)
    (code >= 0xf900 && code <= 0xfaff) ||
    // CJK Unified Ideographs Extension A (e.g., 㐀)
    (code >= 0x3400 && code <= 0x4dbf) ||
    // Fullwidth Forms (e.g., Ａ, １, ！)
    (code >= 0xff01 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    // Hangul Syllables (Korean, e.g., 한, 국)
    (code >= 0xac00 && code <= 0xd7a3) ||
    // Hiragana & Katakana (Japanese, e.g., あ, ア)
    (code >= 0x3040 && code <= 0x30ff) ||
    // CJK Symbols and Punctuation (e.g., 【 】 「 」)
    (code >= 0x3000 && code <= 0x303f) ||
    // Emoji Ranges (e.g., 🌐, 🚀)
    (code >= 0x1f300 && code <= 0x1f64f) ||
    (code >= 0x1f680 && code <= 0x1f6ff) ||
    (code >= 0x1f900 && code <= 0x1f9ff) ||
    // Miscellaneous Symbols (e.g., ☀, ★, ♪)
    (code >= 0x2600 && code <= 0x26ff) ||
    // Dingbats (e.g., ✂, ✉, ✓)
    (code >= 0x2700 && code <= 0x27bf)
  );
}

/**
 * Calculates the total visual width of a string in a terminal grid.
 * Accounts for ANSI escape codes (0 width) and wide characters (2 width).
 */
export function getStringWidth(text: string): number {
  if (!text) return 0;

  // Remove ANSI escape codes before calculating width
  const cleanText = text.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '');

  let width = 0;
  for (const char of cleanText) {
    width += isWideChar(char) ? 2 : 1;
  }
  return width;
}

/**
 * Crops a string to a specific visual width.
 * Correctly handles multi-byte and wide characters.
 */
export function cropString(text: string, maxWidth: number): string {
  if (!text || maxWidth <= 0) return '';
  if (getStringWidth(text) <= maxWidth) return text;

  let result = '';
  let currentWidth = 0;

  for (const char of text) {
    const charWidth = isWideChar(char) ? 2 : 1;
    if (currentWidth + charWidth > maxWidth) break;
    result += char;
    currentWidth += charWidth;
  }

  return result;
}

/**
 * Wraps text into lines based on a maximum visual width.
 */
export function wrapText(text: string, maxWidth: number): string[] {
  if (!text) return [''];
  if (maxWidth <= 0) return [text];

  const result: string[] = [];
  const paragraphs = text.split('\n');

  for (const paragraph of paragraphs) {
    if (paragraph === '') {
      result.push('');
      continue;
    }

    const words = paragraph.split(/(\s+)/);
    let currentLine = '';

    for (const word of words) {
      if (word === '') continue;
      
      const wordWidth = getStringWidth(word);
      const lineWidth = getStringWidth(currentLine);

      if (lineWidth + wordWidth <= maxWidth) {
        currentLine += word;
      } else {
        if (currentLine) result.push(currentLine);
        
        // If a single word is wider than maxWidth, force-split it
        if (wordWidth > maxWidth) {
          let remaining = word;
          while (getStringWidth(remaining) > maxWidth) {
            const chunk = cropString(remaining, maxWidth);
            result.push(chunk);
            remaining = remaining.slice(chunk.length);
          }
          currentLine = remaining;
        } else {
          // If word is whitespace, skip it at beginning of line
          if (word.trim() === '') {
            currentLine = '';
          } else {
            currentLine = word;
          }
        }
      }
    }

    if (currentLine) result.push(currentLine);
  }

  return result.length > 0 ? result : [''];
}

/**
 * Pads a string to a target visual width.
 */
export function padToWidth(
  text: string,
  width: number,
  align: 'left' | 'right' | 'center' = 'left',
  char: string = ' '
): string {
  const currentWidth = getStringWidth(text);
  if (currentWidth >= width) return text;

  const totalPadding = width - currentWidth;
  if (align === 'left') {
    return text + char.repeat(totalPadding);
  } else if (align === 'right') {
    return char.repeat(totalPadding) + text;
  } else {
    const leftPadding = Math.floor(totalPadding / 2);
    const rightPadding = totalPadding - leftPadding;
    return char.repeat(leftPadding) + text + char.repeat(rightPadding);
  }
}