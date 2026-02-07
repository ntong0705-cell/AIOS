/**
 * TML Style Renderers
 * Implements Color and Effect tag renderers for ANSI styling.
 */

import { TMLNode, RenderContext, registerTagRenderer } from './tags';
import { BaseRenderer } from './base-renderer';
import { AnsiBuffer, AnsiStyle } from './ansi-buffer';
import { parseColor, parseBgColor } from './color-utils';

/** Effect types supported by the Effect tag */
type EffectType = 'bold' | 'dim' | 'underline' | 'blink';

/**
 * Color tag renderer: <Color fg="red" bg="blue">content</Color>
 * Supports named colors, hex colors (#RRGGBB), and 256-color indices.
 */
export class ColorRenderer extends BaseRenderer {
  render(
    buffer: AnsiBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const fg = attributes.fg;
    const bg = attributes.bg;

    // Build new style by inheriting from parent context
    const newStyle: AnsiStyle = { ...context.style };

    // Apply foreground color if specified
    if (fg) {
      const fgCode = parseColor(fg);
      if (fgCode) {
        newStyle.color = fgCode;
      }
    }

    // Apply background color if specified
    if (bg) {
      const bgCode = parseBgColor(bg);
      if (bgCode) {
        newStyle.bgColor = bgCode;
      }
    }

    // Create child context with inherited style and render
    const childContext = this.createChildContext(context, { style: newStyle });
    this.renderChildren(buffer, children, childContext);
  }

  // Override to use imported functions from tags module
  protected override getTagRenderer(name: string): import('./tags').TagRenderer | undefined {
    const { getTagRenderer } = require('./tags');
    return getTagRenderer(name);
  }

  protected override calculateTagHeight(tag: import('./tags').TMLTag, availableHeight: number): number {
    const { calculateTagHeight } = require('./tags');
    return calculateTagHeight(tag, availableHeight);
  }
}

/**
 * Effect tag renderer: <Effect type="bold|dim|underline|blink">content</Effect>
 * Applies ANSI text effects to child content.
 */
export class EffectRenderer extends BaseRenderer {
  render(
    buffer: AnsiBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const effectType = attributes.type as EffectType;

    // Build new style by inheriting from parent context
    const newStyle: AnsiStyle = { ...context.style };

    // Apply effect based on type
    switch (effectType) {
      case 'bold':
        newStyle.bold = true;
        break;
      case 'dim':
        newStyle.dim = true;
        break;
      case 'underline':
        newStyle.underline = true;
        break;
      case 'blink':
        // Blink is stored in style for ANSI generation
        newStyle.blink = true;
        break;
    }

    // Create child context with inherited style and render
    const childContext = this.createChildContext(context, { style: newStyle });
    this.renderChildren(buffer, children, childContext);
  }

  // Override to use imported functions from tags module
  protected override getTagRenderer(name: string): import('./tags').TagRenderer | undefined {
    const { getTagRenderer } = require('./tags');
    return getTagRenderer(name);
  }

  protected override calculateTagHeight(tag: import('./tags').TMLTag, availableHeight: number): number {
    const { calculateTagHeight } = require('./tags');
    return calculateTagHeight(tag, availableHeight);
  }
}

/**
 * Register the Color and Effect renderers.
 * This should be called during TML initialization.
 */
export function registerStyleRenderers(): void {
  registerTagRenderer('Color', new ColorRenderer());
  registerTagRenderer('Effect', new EffectRenderer());
}
