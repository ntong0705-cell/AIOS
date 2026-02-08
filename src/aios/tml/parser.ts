/**
 * TML Streaming Parser
 * Handles streaming TML content with support for incomplete tags.
 */

import { AnsiBuffer, AnsiStyle } from './ansi-buffer';
import { TMLNode, TMLTag, renderNodeTree, getTagRenderer, registerTagRenderer } from './tags';
import { RefRegistry } from './ref-registry';
import { StyleTracker, StyleUsage } from './style-tracker';
import { ColorRenderer, EffectRenderer } from './style-renderers';
import { getDiagnostics } from '../kernel/diagnostics';

// Register Color and Effect renderers at module load time
// This avoids circular dependencies while ensuring renderers are available
registerTagRenderer('Color', new ColorRenderer());
registerTagRenderer('Effect', new EffectRenderer());

/** Parser state for streaming */
enum ParserState {
  TEXT = 'text',
  TAG_START = 'tag_start',           // After '<'
  TAG_NAME = 'tag_name',             // Reading tag name
  TAG_ATTRS = 'tag_attrs',           // Reading attributes (between tag name and '>')
  ATTR_NAME = 'attr_name',           // Reading attribute name
  ATTR_EQ = 'attr_eq',               // After attribute name, waiting for '='
  ATTR_VALUE_START = 'attr_value_start', // After '=', waiting for quote
  ATTR_VALUE = 'attr_value',         // Reading attribute value
  CLOSE_TAG = 'close_tag',           // After '</'
  CLOSE_TAG_NAME = 'close_tag_name', // Reading close tag name
  COMMENT = 'comment',               // Inside <!-- -->
}

/** Streaming TML Parser */
export class StreamingTMLParser {
  private buffer: AnsiBuffer;
  private refRegistry: RefRegistry = new RefRegistry();  // NEW
  private styleTracker: StyleTracker = new StyleTracker(); // NEW
  private inputBuffer: string = '';
  private state: ParserState = ParserState.TEXT;
  private nodeStack: TMLTag[] = [];
  private currentTag: Partial<TMLTag> | null = null;
  private currentAttrName: string = '';
  private currentAttrValue: string = '';
  private attrQuote: string = '';
  private textBuffer: string = '';
  private commentBuffer: string = '';
  private tagNameBuffer: string = '';
  private parsedNodes: TMLNode[] = [];
  private needsRender: boolean = false;

  constructor() {
    this.buffer = new AnsiBuffer();
  }

  /**
   * Feed a chunk of TML content to the parser.
   * Handles incomplete tags by buffering until complete.
   */
  feed(chunk: string): void {
    this.inputBuffer += chunk;
    this.processBuffer();
  }

  /**
   * Process the input buffer character by character.
   */
  private processBuffer(): void {
    let i = 0;

    while (i < this.inputBuffer.length) {
      const char = this.inputBuffer[i];
      const processed = this.processChar(char);

      if (processed) {
        i++;
      } else {
        // Character not processed (incomplete), stop and wait for more
        break;
      }
    }

    // Keep unprocessed characters in buffer
    this.inputBuffer = this.inputBuffer.slice(i);

    // Render if needed
    if (this.needsRender) {
      this.render();
      this.needsRender = false;
    }
  }

  /**
   * Process a single character based on current state.
   * Returns true if character was consumed, false if we need to wait.
   */
  private processChar(char: string): boolean {
    switch (this.state) {
      case ParserState.TEXT:
        return this.processTextChar(char);

      case ParserState.TAG_START:
        return this.processTagStartChar(char);

      case ParserState.TAG_NAME:
        return this.processTagNameChar(char);

      case ParserState.TAG_ATTRS:
        return this.processTagAttrsChar(char);

      case ParserState.ATTR_NAME:
        return this.processAttrNameChar(char);

      case ParserState.ATTR_EQ:
        return this.processAttrEqChar(char);

      case ParserState.ATTR_VALUE_START:
        return this.processAttrValueStartChar(char);

      case ParserState.ATTR_VALUE:
        return this.processAttrValueChar(char);

      case ParserState.CLOSE_TAG:
        return this.processCloseTagChar(char);

      case ParserState.CLOSE_TAG_NAME:
        return this.processCloseTagNameChar(char);

      case ParserState.COMMENT:
        return this.processCommentChar(char);

      default:
        return true;
    }
  }

  private processTextChar(char: string): boolean {
    if (char === '<') {
      // Flush text buffer before starting tag
      if (this.textBuffer) {
        // Track ASCII count for telemetry
        getDiagnostics().addAsciiCount(this.textBuffer.length);
        this.addTextNode(this.textBuffer);
        this.textBuffer = '';
      }
      this.state = ParserState.TAG_START;
      return true;
    }

    this.textBuffer += char;
    return true;
  }

  private processTagStartChar(char: string): boolean {
    if (char === '/') {
      this.state = ParserState.CLOSE_TAG;
      this.tagNameBuffer = '';
      return true;
    }

    if (char === '!') {
      // Potential comment start, need to check for '--'
      if (this.inputBuffer.length >= 4) {
        const nextThree = this.inputBuffer.slice(1, 4);
        if (nextThree === '!--') {
          this.state = ParserState.COMMENT;
          this.commentBuffer = '';
          return true;
        }
      }
      // Not enough data to determine, wait
      return false;
    }

    if (/[a-zA-Z]/.test(char)) {
      this.state = ParserState.TAG_NAME;
      this.tagNameBuffer = char;
      this.currentTag = { name: char as TMLTag['name'], attributes: {}, children: [] };
      return true;
    }

    // Invalid character after '<', treat as literal
    getDiagnostics().logEvent(
      'TML_PARSE_ERR',
      `Invalid character '${char}' after '<'`,
      'WARN',
      { char }
    );
    this.textBuffer += '<' + char;
    this.state = ParserState.TEXT;
    return true;
  }

  private processTagNameChar(char: string): boolean {
    if (/[a-zA-Z0-9]/.test(char)) {
      this.tagNameBuffer += char;
      if (this.currentTag) {
        this.currentTag.name = this.tagNameBuffer as TMLTag['name'];
      }
      return true;
    }

    if (char === '>') {
      // Opening tag complete
      this.finishOpeningTag();
      return true;
    }

    if (/\s/.test(char)) {
      // Tag name complete, move to attributes
      this.state = ParserState.TAG_ATTRS;
      return true;
    }

    // Unexpected character
    getDiagnostics().logEvent(
      'TML_PARSE_ERR',
      `Unexpected character '${char}' in tag name '${this.tagNameBuffer}'`,
      'WARN',
      { char, tagName: this.tagNameBuffer }
    );
    this.textBuffer += '<' + this.tagNameBuffer + char;
    this.resetTagState();
    return true;
  }

  private processTagAttrsChar(char: string): boolean {
    if (char === '>') {
      this.finishOpeningTag();
      return true;
    }

    if (char === '/') {
      // Check for self-closing tag '/>'
      // We need to look at the next character
      return false; // Wait for more data
    }

    if (/[a-zA-Z]/.test(char)) {
      this.currentAttrName = char;
      this.state = ParserState.ATTR_NAME;
      return true;
    }

    if (/\s/.test(char)) {
      // Skip whitespace
      return true;
    }

    // Unexpected character, skip
    return true;
  }

  private processAttrNameChar(char: string): boolean {
    if (/[a-zA-Z0-9\-]/.test(char)) {
      this.currentAttrName += char;
      return true;
    }

    if (char === '=') {
      this.state = ParserState.ATTR_VALUE_START;
      return true;
    }

    if (/\s/.test(char)) {
      // Attribute name complete, wait for '=' or next attribute
      this.state = ParserState.ATTR_EQ;
      return true;
    }

    if (char === '>') {
      // Boolean attribute (no value)
      if (this.currentTag) {
        this.currentTag.attributes = this.currentTag.attributes || {};
        this.currentTag.attributes[this.currentAttrName] = 'true';
      }
      this.finishOpeningTag();
      return true;
    }

    // Unexpected character
    this.resetTagState();
    return true;
  }

  private processAttrEqChar(char: string): boolean {
    if (char === '=') {
      this.state = ParserState.ATTR_VALUE_START;
      return true;
    }

    if (/\s/.test(char)) {
      // Skip whitespace
      return true;
    }

    if (char === '>') {
      // Boolean attribute
      if (this.currentTag) {
        this.currentTag.attributes = this.currentTag.attributes || {};
        this.currentTag.attributes[this.currentAttrName] = 'true';
      }
      this.finishOpeningTag();
      return true;
    }

    if (/[a-zA-Z]/.test(char)) {
      // Next attribute started, current was boolean
      if (this.currentTag) {
        this.currentTag.attributes = this.currentTag.attributes || {};
        this.currentTag.attributes[this.currentAttrName] = 'true';
      }
      this.currentAttrName = char;
      this.state = ParserState.ATTR_NAME;
      return true;
    }

    // Unexpected
    this.resetTagState();
    return true;
  }

  private processAttrValueStartChar(char: string): boolean {
    if (char === '"' || char === "'") {
      this.attrQuote = char;
      this.currentAttrValue = '';
      this.state = ParserState.ATTR_VALUE;
      return true;
    }

    if (/\s/.test(char)) {
      // Skip whitespace before value
      return true;
    }

    // Unquoted value
    this.attrQuote = '';
    this.currentAttrValue = char;
    this.state = ParserState.ATTR_VALUE;
    return true;
  }

  private processAttrValueChar(char: string): boolean {
    if (this.attrQuote) {
      // Quoted value
      if (char === this.attrQuote) {
        // End of quoted value
        if (this.currentTag) {
          this.currentTag.attributes = this.currentTag.attributes || {};
          this.currentTag.attributes[this.currentAttrName] = this.currentAttrValue;
        }
        this.currentAttrName = '';
        this.currentAttrValue = '';
        this.attrQuote = '';
        this.state = ParserState.TAG_ATTRS;
      } else {
        this.currentAttrValue += char;
      }
      return true;
    }

    // Unquoted value
    if (/\s/.test(char)) {
      // End of unquoted value
      if (this.currentTag) {
        this.currentTag.attributes = this.currentTag.attributes || {};
        this.currentTag.attributes[this.currentAttrName] = this.currentAttrValue;
      }
      this.currentAttrName = '';
      this.currentAttrValue = '';
      this.attrQuote = '';
      this.state = ParserState.TAG_ATTRS;
      return true;
    }

    if (char === '>') {
      // End of tag
      if (this.currentTag) {
        this.currentTag.attributes = this.currentTag.attributes || {};
        this.currentTag.attributes[this.currentAttrName] = this.currentAttrValue;
      }
      this.finishOpeningTag();
      return true;
    }

    // Part of unquoted value
    this.currentAttrValue += char;
    return true;
  }

  private processCloseTagChar(char: string): boolean {
    if (/[a-zA-Z]/.test(char)) {
      this.tagNameBuffer = char;
      this.state = ParserState.CLOSE_TAG_NAME;
      return true;
    }

    // Unexpected character
    getDiagnostics().logEvent(
      'TML_PARSE_ERR',
      `Unexpected character '${char}' in close tag start`,
      'WARN',
      { char }
    );
    this.textBuffer += '</' + char;
    this.resetTagState();
    return true;
  }

  private processCloseTagNameChar(char: string): boolean {
    if (/[a-zA-Z0-9]/.test(char)) {
      this.tagNameBuffer += char;
      return true;
    }

    if (char === '>') {
      this.finishClosingTag();
      return true;
    }

    if (/\s/.test(char)) {
      // Skip whitespace after tag name, wait for '>'
      return true;
    }

    // Unexpected character in close tag
    getDiagnostics().logEvent(
      'TML_PARSE_ERR',
      `Unexpected character '${char}' in close tag name '${this.tagNameBuffer}'`,
      'WARN',
      { char, tagName: this.tagNameBuffer }
    );
    this.textBuffer += '</' + this.tagNameBuffer + char;
    this.resetTagState();
    return true;
  }

  private processCommentChar(char: string): boolean {
    this.commentBuffer += char;

    // Check for '-->' to end comment
    if (this.commentBuffer.endsWith('-->')) {
      this.state = ParserState.TEXT;
      this.commentBuffer = '';
    }

    return true;
  }

  private finishOpeningTag(): void {
    if (!this.currentTag || !this.currentTag.name) {
      this.resetTagState();
      return;
    }

    // Track tag count for telemetry
    getDiagnostics().incrementTagCount();

    const tag: TMLTag = {
      name: this.currentTag.name as TMLTag['name'],
      attributes: this.currentTag.attributes || {},
      children: [],
    };

    // Push onto stack to collect children
    this.nodeStack.push(tag);

    this.resetTagState();
    this.needsRender = true;
  }

  private finishClosingTag(): void {
    const tagName = this.tagNameBuffer;

    // Find matching opening tag (most recent/innermost match)
    const stackIndex = this.nodeStack.findLastIndex(t => t.name === tagName);

    if (stackIndex !== -1) {
      // Close all tags up to and including the matched tag
      const tagsToClose = this.nodeStack.splice(stackIndex);

      // Add the outermost closed tag as a node
      if (tagsToClose.length > 0) {
        const closedTag = tagsToClose[0];
        // Attach any nested tags that were closed as children
        for (let i = 1; i < tagsToClose.length; i++) {
          closedTag.children.push({ type: 'tag', tag: tagsToClose[i] });
        }
        this.addTagNode(closedTag);
      }
    } else {
      // Mismatched closing tag, treat as text
      this.textBuffer += '</' + tagName + '>';
    }

    this.resetTagState();
    this.needsRender = true;
  }

  private addTextNode(content: string): void {
    const node: TMLNode = { type: 'text', content };

    if (this.nodeStack.length > 0) {
      const parent = this.nodeStack[this.nodeStack.length - 1];
      parent.children.push(node);
    } else {
      this.parsedNodes.push(node);
    }

    this.needsRender = true;
  }

  private addTagNode(tag: TMLTag): void {
    const node: TMLNode = { type: 'tag', tag };

    if (this.nodeStack.length > 0) {
      const parent = this.nodeStack[this.nodeStack.length - 1];
      parent.children.push(node);
    } else {
      this.parsedNodes.push(node);
    }
  }

  private resetTagState(): void {
    this.state = ParserState.TEXT;
    this.currentTag = null;
    this.currentAttrName = '';
    this.currentAttrValue = '';
    this.attrQuote = '';
    this.tagNameBuffer = '';
  }

  private render(): void {
    // Clear buffer and re-render all nodes
    this.buffer.clear();
    this.refRegistry.clear();     // NEW: Clear registry each frame
    this.styleTracker.clear();    // NEW: Clear tracker each frame

    if (this.parsedNodes.length > 0) {
      renderNodeTree(this.buffer, this.parsedNodes, {
        registry: this.refRegistry,    // NEW: Pass registry to render context
        tracker: this.styleTracker     // NEW: Pass tracker to render context
      });
    }

    // Also render any nodes in the stack (incomplete tags)
    for (const tag of this.nodeStack) {
      const renderer = getTagRenderer(tag.name);
      if (renderer) {
        renderer.render(this.buffer, tag.attributes, tag.children, {
          x: 0,
          y: 0,
          width: this.buffer.width,
          height: this.buffer.height,
          registry: this.refRegistry,    // NEW: Pass registry
          tracker: this.styleTracker     // NEW: Pass tracker
        });
      }
    }
  }

  /**
   * Get the ANSI buffer.
   */
  getBuffer(): AnsiBuffer {
    return this.buffer;
  }

  /**
   * Get the RefRegistry for coordinate resolution.
   * NEW: Exposes registry for external access
   */
  getRefRegistry(): RefRegistry {
    return this.refRegistry;
  }

  /**
   * Get the current style usage statistics.
   * NEW: Exposes style tracking for heat calculation
   */
  getStyleUsage(): StyleUsage {
    return this.styleTracker.getUsage();
  }

  /**
   * Get the current ANSI rendered frame.
   */
  getFrame(): string {
    return this.buffer.render();
  }

  /**
   * Get the current ASCII snapshot (no ANSI codes).
   */
  getSnapshot(): string {
    return this.buffer.snapshot();
  }

  /**
   * Check if all tags are properly closed.
   */
  isComplete(): boolean {
    return this.nodeStack.length === 0 && this.state === ParserState.TEXT;
  }

  /**
   * Reset the parser to initial state.
   */
  reset(): void {
    this.buffer.clear();
    this.refRegistry.clear();     // NEW: Clear registry on reset
    this.styleTracker.clear();    // NEW: Clear tracker on reset
    this.inputBuffer = '';
    this.state = ParserState.TEXT;
    this.nodeStack = [];
    this.currentTag = null;
    this.currentAttrName = '';
    this.currentAttrValue = '';
    this.attrQuote = '';
    this.textBuffer = '';
    this.commentBuffer = '';
    this.tagNameBuffer = '';
    this.parsedNodes = [];
    this.needsRender = false;
  }

  /**
   * Force flush any pending text (useful at end of stream).
   * Hardened to handle incomplete states gracefully - never hangs.
   */
  flush(): void {
    // Always flush any pending text buffer first
    if (this.textBuffer) {
      this.addTextNode(this.textBuffer);
      this.textBuffer = '';
    }

    // If we're in TEXT state, just render and return
    if (this.state === ParserState.TEXT) {
      this.render();
      return;
    }

    // Handle incomplete states by dumping buffer as raw text
    // This ensures the parser NEVER stalls - incomplete states always resolve to output
    let pending = '';

    switch (this.state) {
      case ParserState.TAG_START:
        // Just '<' seen, nothing else
        pending = '<';
        break;

      case ParserState.TAG_NAME:
        // '<' + partial tag name
        pending = '<' + this.tagNameBuffer;
        break;

      case ParserState.TAG_ATTRS:
        // '<' + tag name + space/attrs started
        pending = '<' + (this.currentTag?.name || '');
        break;

      case ParserState.ATTR_NAME:
        // Tag with attribute name but no value yet
        pending = '<' + (this.currentTag?.name || '') + ' ' + this.currentAttrName;
        break;

      case ParserState.ATTR_EQ:
        // Tag with attribute name and '=' but no value
        pending = '<' + (this.currentTag?.name || '') + ' ' + this.currentAttrName + '=';
        break;

      case ParserState.ATTR_VALUE_START:
        // After '=' waiting for quote or value
        pending = '<' + (this.currentTag?.name || '') + ' ' + this.currentAttrName + '=';
        break;

      case ParserState.ATTR_VALUE:
        // In the middle of attribute value
        pending = '<' + (this.currentTag?.name || '') + ' ' + this.currentAttrName + '=';
        if (this.attrQuote) {
          pending += this.attrQuote + this.currentAttrValue;
        } else {
          pending += this.currentAttrValue;
        }
        break;

      case ParserState.CLOSE_TAG:
        // '</' seen but no tag name
        pending = '</';
        break;

      case ParserState.CLOSE_TAG_NAME:
        // '</' + partial tag name
        pending = '</' + this.tagNameBuffer;
        break;

      case ParserState.COMMENT:
        // Unclosed comment - auto-close it by escaping the content
        // Don't include the <!-- prefix, just dump the comment content as-is
        // This prevents the comment from being interpreted as markup
        pending = '<!--' + this.commentBuffer;
        // Log the unclosed comment for debugging
        getDiagnostics().logEvent(
          'TML_FLUSH',
          'Unclosed comment auto-closed during flush',
          'DEBUG',
          { commentLength: this.commentBuffer.length }
        );
        break;

      default:
        // Unknown state - dump input buffer as raw text as fallback
        pending = this.inputBuffer;
        break;
    }

    // Always output the pending content as text (never discard)
    if (pending) {
      this.addTextNode(pending);
    }

    // Clear all state buffers to ensure clean state
    this.inputBuffer = '';
    this.commentBuffer = '';
    this.tagNameBuffer = '';
    this.currentAttrName = '';
    this.currentAttrValue = '';
    this.attrQuote = '';
    this.currentTag = null;

    // Reset to TEXT state and force render
    this.state = ParserState.TEXT;
    this.render();
  }
}

/** Parse complete TML content (non-streaming) */
export function parseTML(content: string): TMLNode[] {
  const parser = new StreamingTMLParser();
  parser.feed(content);
  parser.flush();

  // Collect all nodes from parsed nodes and stack
  const nodes: TMLNode[] = [...(parser as unknown as { parsedNodes: TMLNode[] }).parsedNodes];

  // Add any unclosed tags as text
  const stack = (parser as unknown as { nodeStack: TMLTag[] }).nodeStack;
  for (const tag of stack) {
    nodes.push({
      type: 'text',
      content: `<${tag.name}${formatAttrs(tag.attributes)}>`,
    });
    for (const child of tag.children) {
      nodes.push(child);
    }
  }

  return nodes;
}

/** Format attributes for display */
function formatAttrs(attrs: Record<string, string>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(attrs)) {
    if (value === 'true') {
      parts.push(key);
    } else {
      parts.push(`${key}="${value}"`);
    }
  }
  return parts.length > 0 ? ' ' + parts.join(' ') : '';
}
