/**
 * TML Streaming Parser
 * Handles streaming TML content with support for incomplete tags.
 */

import { AnsiBuffer } from './ansi-buffer';
import { TMLNode, TMLTag, renderNodeTree, getTagRenderer, registerTagRenderer } from './tags';
import { RefRegistry } from './ref-registry';
import { StyleTracker, StyleUsage } from './style-tracker';
import { ColorRenderer, EffectRenderer } from './style-renderers';
import { getTMLDiagnostics } from './diagnostics-sink';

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
  TAG_SELF_CLOSE = 'tag_self_close', // After '/>'
}

/** State handler function type */
type StateHandler = (char: string) => boolean;

/** Streaming TML Parser */
export class StreamingTMLParser {
  private buffer: AnsiBuffer;
  private refRegistry: RefRegistry = new RefRegistry();
  private styleTracker: StyleTracker = new StyleTracker();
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

  /** State handler lookup table */
  private readonly stateHandlers: Record<ParserState, StateHandler> = {
    [ParserState.TEXT]: (char) => this.handleText(char),
    [ParserState.TAG_START]: (char) => this.handleTagStart(char),
    [ParserState.TAG_NAME]: (char) => this.handleTagName(char),
    [ParserState.TAG_ATTRS]: (char) => this.handleTagAttrs(char),
    [ParserState.ATTR_NAME]: (char) => this.handleAttrName(char),
    [ParserState.ATTR_EQ]: (char) => this.handleAttrEq(char),
    [ParserState.ATTR_VALUE_START]: (char) => this.handleAttrValueStart(char),
    [ParserState.ATTR_VALUE]: (char) => this.handleAttrValue(char),
    [ParserState.CLOSE_TAG]: (char) => this.handleCloseTag(char),
    [ParserState.CLOSE_TAG_NAME]: (char) => this.handleCloseTagName(char),
    [ParserState.COMMENT]: (char) => this.handleComment(char),
    [ParserState.TAG_SELF_CLOSE]: (char) => this.handleTagSelfClose(char),
  };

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
    while (this.inputBuffer.length > 0) {
      const char = this.inputBuffer[0];
      const processed = this.stateHandlers[this.state](char);

      if (!processed) break;
      
      // Only consume if not already consumed by a sub-handler (like finishSelfClosingTag)
      // Actually, standard handlers should return true to consume one char.
      // If a handler consumes multiple chars, it should return true and adjust inputBuffer.
      // To keep it simple, let's just make finishSelfClosingTag return true but not consume manually.
      this.inputBuffer = this.inputBuffer.slice(1);
    }

    // Render if needed
    if (this.needsRender) {
      this.render();
      this.needsRender = false;
    }
  }

  // ==========================================
  // State Handlers
  // ==========================================

  private handleText(char: string): boolean {
    if (char !== '<') {
      this.textBuffer += char;
      return true;
    }

    this.flushTextBuffer();
    this.state = ParserState.TAG_START;
    return true;
  }

  private handleTagStart(char: string): boolean {
    if (char === '/') {
      this.state = ParserState.CLOSE_TAG;
      this.tagNameBuffer = '';
      return true;
    }

    if (char === '!') {
      return this.tryStartComment();
    }

    if (/[a-zA-Z]/.test(char)) {
      this.startTagName(char);
      return true;
    }

    this.logParseError(`Invalid character '${char}' after '<'`, { char });
    this.textBuffer += '<' + char;
    this.state = ParserState.TEXT;
    return true;
  }

  private handleTagName(char: string): boolean {
    if (/[a-zA-Z0-9]/.test(char)) {
      this.tagNameBuffer += char;
      this.currentTag!.name = this.tagNameBuffer as TMLTag['name'];
      return true;
    }

    if (char === '>') {
      this.finishOpeningTag();
      return true;
    }

    if (/\s/.test(char)) {
      this.state = ParserState.TAG_ATTRS;
      return true;
    }

    this.logParseError(
      `Unexpected character '${char}' in tag name '${this.tagNameBuffer}'`,
      { char, tagName: this.tagNameBuffer }
    );
    this.textBuffer += '<' + this.tagNameBuffer + char;
    this.resetTagState();
    return true;
  }

  private handleTagAttrs(char: string): boolean {
    if (char === '>') {
      this.finishOpeningTag();
      return true;
    }

    if (char === '/') {
      this.state = ParserState.TAG_SELF_CLOSE;
      return true;
    }

    if (/[a-zA-Z]/.test(char)) {
      this.currentAttrName = char;
      this.state = ParserState.ATTR_NAME;
      return true;
    }

    return true; // Skip whitespace and unexpected chars
  }

  private handleTagSelfClose(char: string): boolean {
    if (char === '>') {
      this.finishSelfClosingTag();
      return true;
    }

    this.logParseError(`Unexpected character '${char}' in self-closing tag`, { char });
    this.resetTagState();
    return true;
  }

  private finishSelfClosingTag(): void {
    if (!this.currentTag?.name) {
      this.resetTagState();
      return;
    }

    getTMLDiagnostics().incrementTagCount();

    const tag: TMLTag = {
      name: this.currentTag.name as TMLTag['name'],
      attributes: this.currentTag.attributes || {},
      children: [],
    };

    this.addTagNode(tag);
    this.resetTagState();
    this.needsRender = true;
  }

  private handleAttrName(char: string): boolean {
    if (/[a-zA-Z0-9\-]/.test(char)) {
      this.currentAttrName += char;
      return true;
    }

    if (char === '=') {
      this.state = ParserState.ATTR_VALUE_START;
      return true;
    }

    if (/\s/.test(char)) {
      this.state = ParserState.ATTR_EQ;
      return true;
    }

    if (char === '>') {
      this.setBooleanAttribute();
      this.finishOpeningTag();
      return true;
    }

    this.resetTagState();
    return true;
  }

  private handleAttrEq(char: string): boolean {
    if (char === '=') {
      this.state = ParserState.ATTR_VALUE_START;
      return true;
    }

    if (/\s/.test(char)) {
      return true; // Skip whitespace
    }

    if (char === '>') {
      this.setBooleanAttribute();
      this.finishOpeningTag();
      return true;
    }

    if (/[a-zA-Z]/.test(char)) {
      this.setBooleanAttribute();
      this.currentAttrName = char;
      this.state = ParserState.ATTR_NAME;
      return true;
    }

    this.resetTagState();
    return true;
  }

  private handleAttrValueStart(char: string): boolean {
    if (char === '"' || char === "'") {
      this.attrQuote = char;
      this.currentAttrValue = '';
      this.state = ParserState.ATTR_VALUE;
      return true;
    }

    if (/\s/.test(char)) {
      return true; // Skip whitespace before value
    }

    // Unquoted value
    this.attrQuote = '';
    this.currentAttrValue = char;
    this.state = ParserState.ATTR_VALUE;
    return true;
  }

  private handleAttrValue(char: string): boolean {
    if (this.attrQuote) {
      return this.handleQuotedValue(char);
    }
    return this.handleUnquotedValue(char);
  }

  private handleCloseTag(char: string): boolean {
    if (/[a-zA-Z]/.test(char)) {
      this.tagNameBuffer = char;
      this.state = ParserState.CLOSE_TAG_NAME;
      return true;
    }

    this.logParseError(`Unexpected character '${char}' in close tag start`, { char });
    this.textBuffer += '</' + char;
    this.resetTagState();
    return true;
  }

  private handleCloseTagName(char: string): boolean {
    if (/[a-zA-Z0-9]/.test(char)) {
      this.tagNameBuffer += char;
      return true;
    }

    if (char === '>') {
      this.finishClosingTag();
      return true;
    }

    if (/\s/.test(char)) {
      return true; // Skip whitespace, wait for '>'
    }

    this.logParseError(
      `Unexpected character '${char}' in close tag name '${this.tagNameBuffer}'`,
      { char, tagName: this.tagNameBuffer }
    );
    this.textBuffer += '</' + this.tagNameBuffer + char;
    this.resetTagState();
    return true;
  }

  private handleComment(char: string): boolean {
    this.commentBuffer += char;

    if (this.commentBuffer.endsWith('-->')) {
      this.state = ParserState.TEXT;
      this.commentBuffer = '';
    }

    return true;
  }

  // ==========================================
  // Helper Methods
  // ==========================================

  private handleQuotedValue(char: string): boolean {
    if (char === this.attrQuote) {
      this.setAttribute(this.currentAttrName, this.currentAttrValue);
      this.clearAttrState();
      this.state = ParserState.TAG_ATTRS;
      return true;
    }

    this.currentAttrValue += char;
    return true;
  }

  private handleUnquotedValue(char: string): boolean {
    if (/\s/.test(char)) {
      this.setAttribute(this.currentAttrName, this.currentAttrValue);
      this.clearAttrState();
      this.state = ParserState.TAG_ATTRS;
      return true;
    }

    if (char === '>') {
      this.setAttribute(this.currentAttrName, this.currentAttrValue);
      this.finishOpeningTag();
      return true;
    }

    this.currentAttrValue += char;
    return true;
  }

  private tryStartComment(): boolean {
    if (this.inputBuffer.length < 4) {
      return false; // Not enough data to determine, wait
    }

    const nextThree = this.inputBuffer.slice(1, 4);
    if (nextThree !== '!--') {
      return false;
    }

    this.state = ParserState.COMMENT;
    this.commentBuffer = '';
    return true;
  }

  private startTagName(char: string): void {
    this.state = ParserState.TAG_NAME;
    this.tagNameBuffer = char;
    this.currentTag = { name: char as TMLTag['name'], attributes: {}, children: [] };
  }

  private flushTextBuffer(): void {
    if (!this.textBuffer) return;

    getTMLDiagnostics().addAsciiCount(this.textBuffer.length);
    this.addTextNode(this.textBuffer);
    this.textBuffer = '';
  }

  private setAttribute(name: string, value: string): void {
    if (!this.currentTag) return;
    this.currentTag.attributes = this.currentTag.attributes || {};
    this.currentTag.attributes[name] = value;
  }

  private setBooleanAttribute(): void {
    this.setAttribute(this.currentAttrName, 'true');
  }

  private clearAttrState(): void {
    this.currentAttrName = '';
    this.currentAttrValue = '';
    this.attrQuote = '';
  }

  private logParseError(message: string, context: Record<string, unknown>): void {
    getTMLDiagnostics().logEvent('TML_PARSE_ERR', message, 'WARN', context);
  }

  private resetTagState(): void {
    this.state = ParserState.TEXT;
    this.currentTag = null;
    this.clearAttrState();
    this.tagNameBuffer = '';
  }

  // ==========================================
  // Tag Lifecycle
  // ==========================================

  private finishOpeningTag(): void {
    if (!this.currentTag?.name) {
      this.resetTagState();
      return;
    }

    getTMLDiagnostics().incrementTagCount();

    const tag: TMLTag = {
      name: this.currentTag.name as TMLTag['name'],
      attributes: this.currentTag.attributes || {},
      children: [],
    };

    this.nodeStack.push(tag);
    this.resetTagState();
    this.needsRender = true;
  }

  private finishClosingTag(): void {
    const tagName = this.tagNameBuffer;
    const stackIndex = this.findLastTagIndex(tagName);

    if (stackIndex !== -1) {
      const tagsToClose = this.nodeStack.splice(stackIndex);
      this.attachClosedTags(tagsToClose);
    } else {
      this.textBuffer += '</' + tagName + '>';
    }

    this.resetTagState();
    this.needsRender = true;
  }

  private attachClosedTags(tagsToClose: TMLTag[]): void {
    if (tagsToClose.length === 0) return;

    const closedTag = tagsToClose[0];
    for (let i = 1; i < tagsToClose.length; i++) {
      closedTag.children.push({ type: 'tag', tag: tagsToClose[i] });
    }
    this.addTagNode(closedTag);
  }

  private findLastTagIndex(tagName: string): number {
    for (let i = this.nodeStack.length - 1; i >= 0; i--) {
      if (this.nodeStack[i].name === tagName) {
        return i;
      }
    }
    return -1;
  }

  // ==========================================
  // Node Management
  // ==========================================

  private addTextNode(content: string): void {
    const node: TMLNode = { type: 'text', content };
    this.addNode(node);
    this.needsRender = true;
  }

  private addTagNode(tag: TMLTag): void {
    const node: TMLNode = { type: 'tag', tag };
    this.addNode(node);
  }

  private addNode(node: TMLNode): void {
    const parent = this.nodeStack[this.nodeStack.length - 1];
    if (parent) {
      parent.children.push(node);
    } else {
      this.parsedNodes.push(node);
    }
  }

  // ==========================================
  // Rendering
  // ==========================================

  private render(): void {
    this.buffer.clear();
    this.refRegistry.clear();
    this.styleTracker.clear();

    if (this.parsedNodes.length > 0) {
      renderNodeTree(this.buffer, this.parsedNodes, {
        registry: this.refRegistry,
        tracker: this.styleTracker,
      });
    }

    this.renderStackTags();
  }

  private renderStackTags(): void {
    for (const tag of this.nodeStack) {
      const renderer = getTagRenderer(tag.name);
      if (!renderer) continue;

      renderer.render(this.buffer, tag.attributes, tag.children, {
        x: 0,
        y: 0,
        width: this.buffer.width,
        height: this.buffer.height,
        registry: this.refRegistry,
        tracker: this.styleTracker,
      });
    }
  }

  // ==========================================
  // Public API
  // ==========================================

  /**
   * Get the ANSI buffer.
   */
  getBuffer(): AnsiBuffer {
    return this.buffer;
  }

  /**
   * Get the RefRegistry for coordinate resolution.
   */
  getRefRegistry(): RefRegistry {
    return this.refRegistry;
  }

  /**
   * Get the current style usage statistics.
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
    this.refRegistry.clear();
    this.styleTracker.clear();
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
    this.flushTextBuffer();

    if (this.state === ParserState.TEXT) {
      this.render();
      return;
    }

    const pending = this.buildPendingContent();
    if (pending) {
      this.addTextNode(pending);
    }

    this.clearStateBuffers();
    this.state = ParserState.TEXT;
    this.render();
  }

  private buildPendingContent(): string {
    switch (this.state) {
      case ParserState.TAG_START:
        return '<';
      case ParserState.TAG_NAME:
        return '<' + this.tagNameBuffer;
      case ParserState.TAG_ATTRS:
        return '<' + (this.currentTag?.name || '');
      case ParserState.ATTR_NAME:
        return '<' + (this.currentTag?.name || '') + ' ' + this.currentAttrName;
      case ParserState.ATTR_EQ:
      case ParserState.ATTR_VALUE_START:
        return '<' + (this.currentTag?.name || '') + ' ' + this.currentAttrName + '=';
      case ParserState.ATTR_VALUE:
        return this.buildAttrValuePending();
      case ParserState.CLOSE_TAG:
        return '</';
      case ParserState.CLOSE_TAG_NAME:
        return '</' + this.tagNameBuffer;
      case ParserState.COMMENT:
        this.logUnclosedComment();
        return '<!--' + this.commentBuffer;
      default:
        return this.inputBuffer;
    }
  }

  private buildAttrValuePending(): string {
    let pending = '<' + (this.currentTag?.name || '') + ' ' + this.currentAttrName + '=';
    pending += this.attrQuote ? this.attrQuote + this.currentAttrValue : this.currentAttrValue;
    return pending;
  }

  private logUnclosedComment(): void {
    getTMLDiagnostics().logEvent(
      'TML_FLUSH',
      'Unclosed comment auto-closed during flush',
      'INFO',
      { commentLength: this.commentBuffer.length }
    );
  }

  private clearStateBuffers(): void {
    this.inputBuffer = '';
    this.commentBuffer = '';
    this.tagNameBuffer = '';
    this.currentAttrName = '';
    this.currentAttrValue = '';
    this.attrQuote = '';
    this.currentTag = null;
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
    parts.push(value === 'true' ? key : `${key}="${value}"`);
  }
  return parts.length > 0 ? ' ' + parts.join(' ') : '';
}
