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
