/**
 * AIOS Renderer Utils Tests
 * Tests for CJK handling, border rendering, and text utilities.
 */

import {
  getStringWidth,
  cropString,
  wrapText,
  truncateText,
  padToWidth,
  cropToDimensions,
  getBorderChars,
  createHorizontalBorder,
  createTitleBar,
  BORDER_CHARS,
  calculateFlexLayout,
  getCompactSpacing,
  getCompactBorderStyle,
} from '../utils';
import { RefIndexer } from '../layout';
import { Spinner } from '../components/spinner';
import { ProgressBar } from '../components/progress-bar';
import { GlitchOverlay } from '../components/glitch';
import { Typewriter } from '../components/typewriter';
import type { IVirtualNode, IBox, ISession } from '../../protocol/core';

describe('getStringWidth', () => {
  it('should return correct width for ASCII characters', () => {
    expect(getStringWidth('hello')).toBe(5);
    expect(getStringWidth('')).toBe(0);
    expect(getStringWidth(' ')).toBe(1);
  });

  it('should return 2 for CJK characters', () => {
    expect(getStringWidth('中')).toBe(2);
    expect(getStringWidth('文')).toBe(2);
    expect(getStringWidth('日')).toBe(2);
    expect(getStringWidth('本')).toBe(2);
    expect(getStringWidth('あ')).toBe(2);
    expect(getStringWidth('한')).toBe(2);
  });

  it('should handle mixed ASCII and CJK', () => {
    expect(getStringWidth('Hello世界')).toBe(9); // 5 + 2*2
    expect(getStringWidth('AI中文')).toBe(6); // 2 + 2*2
  });

  it('should handle emoji', () => {
    expect(getStringWidth('🎉')).toBe(2);
    expect(getStringWidth('Hello 🎉 World')).toBe(14);
  });
});

describe('cropString', () => {
  it('should return original string if within width', () => {
    expect(cropString('hello', 10)).toBe('hello');
    expect(cropString('hello', 5)).toBe('hello');
  });

  it('should crop ASCII string to width', () => {
    expect(cropString('hello world', 5)).toBe('hello');
    expect(cropString('hello world', 8)).toBe('hello wo');
  });

  it('should crop CJK string correctly', () => {
    expect(cropString('中文测试', 4)).toBe('中文'); // 2 CJK chars = 4 width
    expect(cropString('中文测试', 5)).toBe('中文'); // 5 width can only fit 2 CJK
    expect(cropString('中文测试', 6)).toBe('中文测'); // 3 CJK chars = 6 width
  });

  it('should handle mixed ASCII and CJK', () => {
    expect(cropString('Hello世界', 7)).toBe('Hello世'); // 5 + 2
    expect(cropString('AI中文', 4)).toBe('AI中'); // 2 + 2
  });
});

describe('wrapText', () => {
  it('should return single line if text fits', () => {
    expect(wrapText('hello', 10)).toEqual(['hello']);
    expect(wrapText('hello world', 20)).toEqual(['hello world']);
  });

  it('should wrap text at word boundaries', () => {
    expect(wrapText('hello world test', 10)).toEqual(['hello ', 'world test']);
    expect(wrapText('one two three', 5)).toEqual(['one ', 'two ', 'three']);
  });

  it('should wrap CJK text correctly', () => {
    const result = wrapText('这是一个很长的中文文本', 6);
    expect(result.length).toBeGreaterThan(1);
    // Each line should not exceed 6 width
    result.forEach(line => {
      expect(getStringWidth(line)).toBeLessThanOrEqual(6);
    });
  });

  it('should handle empty string', () => {
    expect(wrapText('', 10)).toEqual(['']);
  });

  it('should preserve existing newlines', () => {
    expect(wrapText('line1\nline2', 20)).toEqual(['line1', 'line2']);
    expect(wrapText('line1\n\nline3', 20)).toEqual(['line1', '', 'line3']);
  });

  it('should break long words that exceed max width', () => {
    expect(wrapText('supercalifragilistic', 10)).toEqual([
      'supercalif',
      'ragilistic',
    ]);
  });
});

describe('truncateText', () => {
  it('should return original if within width', () => {
    expect(truncateText('hello', 10)).toBe('hello');
    expect(truncateText('hello', 5)).toBe('hello');
  });

  it('should truncate with ellipsis', () => {
    expect(truncateText('hello world', 8)).toBe('hello w…');
    expect(truncateText('hello world', 5)).toBe('hell…');
  });

  it('should handle CJK truncation', () => {
    expect(truncateText('中文测试文本', 7)).toBe('中文测…'); // 6 + 1 for ellipsis
    expect(truncateText('中文测试', 5)).toBe('中文…'); // 4 + 1 for ellipsis
  });

  it('should use custom ellipsis', () => {
    expect(truncateText('hello world', 8, '...')).toBe('hello...');
  });
});

describe('padToWidth', () => {
  it('should pad left by default', () => {
    expect(padToWidth('hi', 5)).toBe('hi   ');
    expect(padToWidth('test', 6)).toBe('test  ');
  });

  it('should pad right when specified', () => {
    expect(padToWidth('hi', 5, 'right')).toBe('   hi');
    expect(padToWidth('test', 6, 'right')).toBe('  test');
  });

  it('should center when specified', () => {
    expect(padToWidth('hi', 5, 'center')).toBe(' hi  ');
    expect(padToWidth('test', 7, 'center')).toBe(' test  ');
  });

  it('should handle CJK characters correctly', () => {
    expect(padToWidth('中文', 6)).toBe('中文  '); // 4 + 2 spaces
    expect(padToWidth('中文', 6, 'center')).toBe(' 中文 '); // 1 left + 4 + 1 right
  });

  it('should return original if already at width', () => {
    expect(padToWidth('hello', 5)).toBe('hello');
  });

  it('should return original if exceeds width', () => {
    expect(padToWidth('hello world', 5)).toBe('hello world');
  });
});

describe('cropToDimensions', () => {
  it('should crop to specified width and height', () => {
    const input = 'line1\nline2\nline3\nline4';
    const result = cropToDimensions(input, 5, 3);
    expect(result).toBe('line1\nline2\nline3');
  });

  it('should pad lines shorter than width', () => {
    const input = 'hi\nhello';
    const result = cropToDimensions(input, 10, 2);
    expect(result).toBe('hi        \nhello     ');
  });

  it('should crop lines longer than width', () => {
    const input = 'superlongline\nshort';
    const result = cropToDimensions(input, 5, 2);
    expect(result).toBe('super\nshort');
  });

  it('should fill with spaces if not enough lines', () => {
    const input = 'line1';
    const result = cropToDimensions(input, 5, 3);
    expect(result).toBe('line1\n     \n     ');
  });

  it('should handle CJK correctly', () => {
    const input = '中文\n测试';
    const result = cropToDimensions(input, 6, 2);
    expect(result).toBe('中文  \n测试  ');
  });

  it('should enforce 30x20 dimensions', () => {
    const input = 'A'.repeat(100);
    const result = cropToDimensions(input, 30, 20);
    const lines = result.split('\n');
    expect(lines.length).toBe(20);
    lines.forEach(line => {
      expect(line.length).toBe(30);
    });
  });
});

describe('getBorderChars', () => {
  it('should return correct chars for single style', () => {
    const chars = getBorderChars('single');
    expect(chars.topLeft).toBe('┌');
    expect(chars.topRight).toBe('┐');
    expect(chars.horizontal).toBe('─');
    expect(chars.vertical).toBe('│');
  });

  it('should return correct chars for double style', () => {
    const chars = getBorderChars('double');
    expect(chars.topLeft).toBe('╔');
    expect(chars.horizontal).toBe('═');
    expect(chars.vertical).toBe('║');
  });

  it('should return correct chars for round style', () => {
    const chars = getBorderChars('round');
    expect(chars.topLeft).toBe('╭');
    expect(chars.topRight).toBe('╮');
  });

  it('should return correct chars for classic style', () => {
    const chars = getBorderChars('classic');
    expect(chars.topLeft).toBe('+');
    expect(chars.horizontal).toBe('-');
    expect(chars.vertical).toBe('|');
  });

  it('should default to single', () => {
    const chars = getBorderChars();
    expect(chars.topLeft).toBe('┌');
  });
});

describe('createHorizontalBorder', () => {
  it('should create top border', () => {
    expect(createHorizontalBorder(5, 'single', true)).toBe('┌───┐');
    expect(createHorizontalBorder(3, 'double', true)).toBe('╔═╗');
  });

  it('should create bottom border', () => {
    expect(createHorizontalBorder(5, 'single', false)).toBe('└───┘');
    expect(createHorizontalBorder(3, 'double', false)).toBe('╚═╝');
  });

  it('should handle minimum width', () => {
    expect(createHorizontalBorder(2, 'single', true)).toBe('┌┐');
    expect(createHorizontalBorder(1, 'single', true)).toBe('┌┐');
  });

  it('should create classic borders', () => {
    expect(createHorizontalBorder(5, 'classic', true)).toBe('+---+');
    expect(createHorizontalBorder(5, 'classic', false)).toBe('+---+');
  });
});

describe('createTitleBar', () => {
  it('should create title bar with centered text', () => {
    const result = createTitleBar(10, 'single', 'Title');
    expect(result).toContain('Title');
    expect(result.startsWith('┌')).toBe(true);
    expect(result.endsWith('┐')).toBe(true);
  });

  it('should truncate long titles', () => {
    const result = createTitleBar(10, 'single', 'Very Long Title');
    expect(getStringWidth(result)).toBe(10);
  });

  it('should work with different border styles', () => {
    expect(createTitleBar(8, 'double', 'Test')).toContain('╔');
    expect(createTitleBar(8, 'round', 'Test')).toContain('╭');
    expect(createTitleBar(8, 'classic', 'Test')).toContain('+');
  });
});

describe('calculateFlexLayout', () => {
  it('should return empty result for empty children', () => {
    const result = calculateFlexLayout([], 30, 20, 'column');
    expect(result.dimensions).toEqual([]);
    expect(result.totalWeight).toBe(0);
  });

  it('should distribute space equally with default weights', () => {
    const children: IVirtualNode[] = [
      { type: 'box', props: {} },
      { type: 'box', props: {} },
    ];
    const result = calculateFlexLayout(children, 30, 20, 'column');
    expect(result.dimensions.length).toBe(2);
    expect(result.dimensions[0].height).toBe(10);
    expect(result.dimensions[1].height).toBe(10);
  });

  it('should distribute space based on flexWeight in column direction', () => {
    const children: IVirtualNode[] = [
      { type: 'box', flexWeight: 1, props: {} },
      { type: 'box', flexWeight: 2, props: {} },
    ];
    const result = calculateFlexLayout(children, 30, 18, 'column');
    expect(result.dimensions[0].height).toBe(6);
    expect(result.dimensions[1].height).toBe(12);
  });

  it('should distribute space based on flexWeight in row direction', () => {
    const children: IVirtualNode[] = [
      { type: 'box', flexWeight: 1, props: {} },
      { type: 'box', flexWeight: 1, props: {} },
    ];
    const result = calculateFlexLayout(children, 30, 20, 'row');
    expect(result.dimensions[0].width).toBe(15);
    expect(result.dimensions[1].width).toBe(15);
    expect(result.dimensions[0].height).toBe(20);
  });

  it('should distribute remaining space to last child', () => {
    const children: IVirtualNode[] = [
      { type: 'box', flexWeight: 1, props: {} },
      { type: 'box', flexWeight: 1, props: {} },
    ];
    const result = calculateFlexLayout(children, 30, 21, 'column');
    // 21 / 2 = 10.5, so first gets 10, second gets 11
    expect(result.dimensions[0].height).toBe(10);
    expect(result.dimensions[1].height).toBe(11);
  });
});

describe('RefIndexer', () => {
  it('should add numeric indices to interactive nodes with id', () => {
    const indexer = new RefIndexer();
    const node: IVirtualNode = {
      type: 'box',
      id: 'submit-btn',
      semanticRole: 'button',
      props: {},
    };

    const result = indexer.process(node);
    expect(result.props._refIndex).toBe('(1)');
  });

  it('should increment indices for multiple nodes', () => {
    const indexer = new RefIndexer();
    const parent: IVirtualNode = {
      type: 'box',
      props: {},
      children: [
        { type: 'box', id: 'btn1', semanticRole: 'button', props: {} },
        { type: 'box', id: 'btn2', semanticRole: 'button', props: {} },
      ],
    };

    const result = indexer.process(parent);
    expect(result.children?.[0].props._refIndex).toBe('(1)');
    expect(result.children?.[1].props._refIndex).toBe('(2)');
  });

  it('should use letter indices when configured', () => {
    const indexer = new RefIndexer();
    indexer.useLetterIndexing(true);
    const node: IVirtualNode = {
      type: 'box',
      id: 'submit-btn',
      semanticRole: 'button',
      props: {},
    };

    const result = indexer.process(node);
    expect(result.props._refIndex).toBe('[A]');
  });

  it('should not add indices to nodes without id', () => {
    const indexer = new RefIndexer();
    const node: IVirtualNode = {
      type: 'box',
      props: {},
    };

    const result = indexer.process(node);
    expect(result.props._refIndex).toBeUndefined();
  });

  it('should not add indices to non-interactive nodes', () => {
    const indexer = new RefIndexer();
    const node: IVirtualNode = {
      type: 'text',
      id: 'label',
      props: { content: 'Label' },
    };

    const result = indexer.process(node);
    expect(result.props._refIndex).toBeUndefined();
  });

  it('should count indexed elements correctly', () => {
    const indexer = new RefIndexer();
    const parent: IVirtualNode = {
      type: 'box',
      props: {},
      children: [
        { type: 'box', id: 'btn1', semanticRole: 'button', props: {} },
        { type: 'box', id: 'btn2', semanticRole: 'button', props: {} },
        { type: 'box', id: 'btn3', semanticRole: 'button', props: {} },
      ],
    };

    indexer.process(parent);
    expect(indexer.getIndexCount()).toBe(3);
  });

  it('should reset index counter', () => {
    const indexer = new RefIndexer();
    const node: IVirtualNode = {
      type: 'box',
      id: 'btn',
      semanticRole: 'button',
      props: {},
    };

    indexer.process(node);
    expect(indexer.getIndexCount()).toBe(1);

    indexer.reset();
    expect(indexer.getIndexCount()).toBe(0);
  });
});

describe('Spinner', () => {
  it('should return initial frame', () => {
    const spinner = new Spinner();
    expect(spinner.getChar()).toBe('/');
  });

  it('should cycle through frames', () => {
    const spinner = new Spinner();
    const frames = ['/', '-', '\\', '|'];

    frames.forEach((expected, i) => {
      if (i > 0) spinner.next();
      expect(spinner.getChar()).toBe(expected);
    });

    // Should cycle back to first
    spinner.next();
    expect(spinner.getChar()).toBe('/');
  });

  it('should reset to first frame', () => {
    const spinner = new Spinner();
    spinner.next();
    spinner.next();
    spinner.reset();
    expect(spinner.getChar()).toBe('/');
  });

  it('should provide all frames', () => {
    const frames = Spinner.getFrames();
    expect(frames).toEqual(['/', '-', '\\', '|']);
  });
});

describe('ProgressBar', () => {
  it('should render empty bar at 0%', () => {
    const bar = ProgressBar.render(0, 10);
    expect(bar).toBe('░░░░░░░░░░');
  });

  it('should render full bar at 100%', () => {
    const bar = ProgressBar.render(100, 10);
    expect(bar).toBe('██████████');
  });

  it('should render partial bar', () => {
    const bar = ProgressBar.render(50, 10);
    expect(bar).toBe('█████░░░░░');
  });

  it('should clamp values to 0-100', () => {
    expect(ProgressBar.render(-10, 5)).toBe('░░░░░');
    expect(ProgressBar.render(110, 5)).toBe('█████');
  });

  it('should show percentage when requested', () => {
    const bar = ProgressBar.render(75, 10, true);
    expect(bar).toContain('75%');
  });

  it('should render compact version', () => {
    const bar = ProgressBar.renderCompact(50);
    expect(bar).toContain('█████');
    expect(bar).toContain('50%');
  });

  it('should render gradient version', () => {
    const bar = ProgressBar.renderGradient(50, 10);
    expect(bar.length).toBe(10);
  });
});

describe('GlitchOverlay', () => {
  it('should return original output when no stress', () => {
    const input = 'Hello World';
    const result = GlitchOverlay.apply(input, 30, 1, 50, 50);
    expect(result).toBe(input);
  });

  it('should apply glitch when heat is high', () => {
    const input = 'Hello World';
    const result = GlitchOverlay.apply(input, 30, 1, 90, 50);
    // Result should still contain most of the original text
    expect(result.length).toBeGreaterThan(0);
  });

  it('should apply glitch when energy is low', () => {
    const input = 'Hello World';
    const result = GlitchOverlay.apply(input, 30, 1, 50, 10);
    expect(result.length).toBeGreaterThan(0);
  });

  it('should create noise pattern', () => {
    const pattern = GlitchOverlay.createNoisePattern(10, 5, 0.5);
    const lines = pattern.split('\n');
    expect(lines.length).toBe(5);
    lines.forEach(line => {
      expect(line.length).toBe(10);
    });
  });

  it('should corrupt text', () => {
    const input = 'Hello World';
    const result = GlitchOverlay.corruptText(input, 1.0);
    expect(result).not.toBe(input);
  });

  it('should check if glitch should be applied based on session', () => {
    const normalSession: ISession = {
      id: 'test',
      mode: { type: 'ROOT', view: 'dashboard' },
      metabolism: { energy: 50, heat: 50, load: 30 },
      ui: { root: { type: 'box', props: {} }, lastUpdated: Date.now() },
      history: [],
      context: {},
      turnCount: 0,
    };

    const stressedSession: ISession = {
      id: 'test',
      mode: { type: 'ROOT', view: 'dashboard' },
      metabolism: { energy: 10, heat: 90, load: 30 },
      ui: { root: { type: 'box', props: {} }, lastUpdated: Date.now() },
      history: [],
      context: {},
      turnCount: 0,
    };

    expect(GlitchOverlay.shouldApplyGlitch(normalSession)).toBe(false);
    expect(GlitchOverlay.shouldApplyGlitch(stressedSession)).toBe(true);
    expect(GlitchOverlay.shouldApplyGlitch(undefined)).toBe(false);
  });

  it('should get glitch intensity', () => {
    const session: ISession = {
      id: 'test',
      mode: { type: 'ROOT', view: 'dashboard' },
      metabolism: { energy: 10, heat: 90, load: 30 },
      ui: { root: { type: 'box', props: {} }, lastUpdated: Date.now() },
      history: [],
      context: {},
      turnCount: 0,
    };

    const intensity = GlitchOverlay.getGlitchIntensity(session);
    expect(intensity).toBeGreaterThan(0);
    expect(intensity).toBeLessThanOrEqual(1);
  });
});

describe('Typewriter', () => {
  it('should start with empty text', () => {
    const typewriter = new Typewriter('Hello');
    expect(typewriter.getCurrentText()).toBe('');
  });

  it('should complete immediately when calling complete()', () => {
    const typewriter = new Typewriter('Hello World');
    typewriter.complete();
    expect(typewriter.getCurrentText()).toBe('Hello World');
    expect(typewriter.isComplete()).toBe(true);
  });

  it('should reset to beginning', () => {
    const typewriter = new Typewriter('Hello');
    typewriter.complete();
    typewriter.reset();
    expect(typewriter.getCurrentText()).toBe('');
    expect(typewriter.isComplete()).toBe(false);
  });
});

describe('Compact mode helpers', () => {
  describe('getCompactSpacing', () => {
    it('should return normal value when not compact', () => {
      expect(getCompactSpacing(4, false)).toBe(4);
      expect(getCompactSpacing(4, undefined)).toBe(4);
    });

    it('should halve value when compact', () => {
      expect(getCompactSpacing(4, true)).toBe(2);
      expect(getCompactSpacing(5, true)).toBe(2); // floor(5/2)
    });

    it('should not go below 0', () => {
      expect(getCompactSpacing(0, true)).toBe(0);
      expect(getCompactSpacing(1, true)).toBe(0);
    });
  });

  describe('getCompactBorderStyle', () => {
    it('should return requested style when not compact', () => {
      expect(getCompactBorderStyle('single', false)).toBe('single');
      expect(getCompactBorderStyle('double', false)).toBe('double');
    });

    it('should default to classic when compact and no style specified', () => {
      expect(getCompactBorderStyle(undefined, true)).toBe('classic');
    });

    it('should respect explicit style even in compact mode', () => {
      expect(getCompactBorderStyle('double', true)).toBe('double');
    });
  });
});
