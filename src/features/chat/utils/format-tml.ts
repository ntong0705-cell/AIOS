export function formatTMLForDisplay(tml: string): string {
  if (!tml || !tml.includes("<")) return tml;

  const tokens = tml.match(/<\/?[^>]+>|[^<]+/g) || [];
  const lines: string[] = [];
  let depth = 0;

  for (const token of tokens) {
    const value = token.trim();
    if (!value) continue;

    const isTag = value.startsWith("<") && value.endsWith(">");
    const isClosing = isTag && value.startsWith("</");
    const isSelfClosing = isTag && value.endsWith("/>");

    if (isClosing) {
      depth = Math.max(0, depth - 1);
    }

    const indent = "  ".repeat(depth);
    lines.push(`${indent}${value}`);

    if (isTag && !isClosing && !isSelfClosing) {
      depth += 1;
    }
  }

  return lines.join("\n");
}
