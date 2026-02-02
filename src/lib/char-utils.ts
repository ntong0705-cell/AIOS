/**
 * Determines if a character should occupy 2 grid cells in a monospace terminal environment.
 * Based on Unicode East Asian Width (EAW) properties.
 */
export function isWideChar(char: string): boolean {
  if (!char) return false;

  const code = char.codePointAt(0);
  if (!code) return false;

  // 1. Standard ASCII and Latin-1 Supplement are always narrow
  if (code <= 0xFF) return false;

  // 2. Wide Character Ranges
  return (
    // CJK Unified Ideographs (e.g., 中, 文, 日)
    (code >= 0x4E00 && code <= 0x9FFF) ||
    // CJK Compatibility Ideographs (e.g., 﨑)
    (code >= 0xF900 && code <= 0xFAFF) ||
    // CJK Unified Ideographs Extension A (e.g., 㐀)
    (code >= 0x3400 && code <= 0x4DBF) ||
    // Fullwidth Forms (e.g., Ａ, １, ！)
    (code >= 0xFF01 && code <= 0xFF60) ||
    (code >= 0xFFE0 && code <= 0xFFE6) ||
    // Hangul Syllables (Korean, e.g., 한, 국)
    (code >= 0xAC00 && code <= 0xD7A3) ||
    // Hiragana & Katakana (Japanese, e.g., あ, ア)
    (code >= 0x3040 && code <= 0x30FF) ||
    // CJK Symbols and Punctuation (e.g., 【 】 「 」)
    (code >= 0x3000 && code <= 0x303F) ||
    // Emoji Ranges (e.g., 🌐, 🚀)
    (code >= 0x1F300 && code <= 0x1F64F) ||
    (code >= 0x1F680 && code <= 0x1F6FF) ||
    (code >= 0x1F900 && code <= 0x1F9FF) ||
    // Miscellaneous Symbols (e.g., ☀, ★, ♪)
    (code >= 0x2600 && code <= 0x26FF) ||
    // Dingbats (e.g., ✂, ✉, ✓)
    (code >= 0x2700 && code <= 0x27BF)
  );
}
