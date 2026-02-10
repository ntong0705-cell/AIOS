// Direct test of renderBoxNode logic
const borderStyle = 'classic';
const width = 10;
const padding = 0;
const children = [{ type: 'text', props: { content: 'Deep' } }];

const chars = {
  tl: '+', tr: '+', bl: '+', br: '+', h: '-', v: '|'
};

const lines: string[] = [];
lines.push(chars.tl + chars.h.repeat(Math.max(0, width - 2)) + chars.tr);

const innerWidth = Math.max(0, width - 2 - padding * 2);
console.log('innerWidth:', innerWidth);

const contentLines: string[] = [];

for (const child of children) {
  if (child.type === 'text') {
    const textContent = child.props.content;
    console.log('textContent:', textContent);
    const textLines = textContent.split('\n');
    console.log('textLines:', textLines);
    for (const line of textLines) {
      if (line.length > innerWidth) {
        contentLines.push(line.slice(0, innerWidth - 1) + '…');
      } else {
        contentLines.push(line.padEnd(innerWidth, ' '));
      }
    }
  }
}

console.log('contentLines:', contentLines);

const contentHeight = Math.max(1, contentLines.length);
console.log('contentHeight:', contentHeight);

for (let i = 0; i < contentHeight; i++) {
  let content = '';
  if (i < contentLines.length) {
    content = contentLines[i];
  } else {
    content = ' '.repeat(innerWidth);
  }
  console.log(`content line ${i}: "${content}"`);

  const paddingStr = ' '.repeat(padding);
  lines.push(chars.v + paddingStr + content + paddingStr + chars.v);
}

lines.push(chars.bl + chars.h.repeat(Math.max(0, width - 2)) + chars.br);

const output = lines.join('\n');
console.log('\n=== Output ===');
console.log(output);
console.log('Contains Deep:', output.includes('Deep'));
