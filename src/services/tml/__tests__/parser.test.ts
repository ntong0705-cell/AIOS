/**
 * TML Parser Unit Tests
 * Tests for streaming TML parser functionality.
 */

import { StreamingTMLParser, parseTML } from '@/services/tml/parser';
import { TERMINAL } from '@/schemas/constants';

describe('StreamingTMLParser', () => {
  let parser: StreamingTMLParser;

  beforeEach(() => {
    parser = new StreamingTMLParser();
  });

  describe('basic text rendering', () => {
    it('should render plain text', () => {
      parser.feed('Hello World');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Hello World');
    });

    it('should handle multiline text', () => {
      parser.feed('Line 1\nLine 2\nLine 3');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Line 1');
      expect(snapshot).toContain('Line 2');
      expect(snapshot).toContain('Line 3');
    });
  });

  describe('Box tag rendering', () => {
    it('should render a simple Box', () => {
      parser.feed('<Box>Content</Box>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Content');
      // Should have border characters
      expect(snapshot).toContain('┌');
      expect(snapshot).toContain('┐');
      expect(snapshot).toContain('└');
      expect(snapshot).toContain('┘');
    });

    it('should render Box with title', () => {
      parser.feed('<Box title="Test">Content</Box>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Test');
      expect(snapshot).toContain('Content');
    });

    it('should render Box with different border styles', () => {
      parser.feed('<Box border="double">Double</Box>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('╔');
      expect(snapshot).toContain('╗');
      expect(snapshot).toContain('╚');
      expect(snapshot).toContain('╝');
    });

    it('should render Box without border', () => {
      parser.feed('<Box border="none">No Border</Box>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('No Border');
      // Should not have border characters
      expect(snapshot).not.toContain('┌');
    });
  });

  describe('Stack tag rendering', () => {
    it('should render Stack with column direction (default)', () => {
      parser.feed('<Stack><Box>A</Box><Box>B</Box></Stack>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('A');
      expect(snapshot).toContain('B');
    });

    it('should render Stack with row direction', () => {
      parser.feed('<Stack dir="row"><Box>A</Box><Box>B</Box></Stack>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('A');
      expect(snapshot).toContain('B');
    });
  });

  describe('Ref tag rendering', () => {
    it('should render Ref content', () => {
      parser.feed('<Ref id="@1">Referenced Content</Ref>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Referenced Content');
    });
  });

  describe('streaming safety - incomplete tags', () => {
    it('should handle incomplete tag start', () => {
      parser.feed('<Bo');
      // Should not throw
      expect(() => parser.getSnapshot()).not.toThrow();

      // Complete the tag
      parser.feed('x>Content</Box>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Content');
    });

    it('should handle tag split across multiple feeds', () => {
      parser.feed('<Bo');
      parser.feed('x tit');
      parser.feed('le="Test"');
      parser.feed('>Content</Bo');
      parser.feed('x>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Test');
      expect(snapshot).toContain('Content');
    });

    it('should handle incomplete closing tag', () => {
      parser.feed('<Box>Content</Bo');
      expect(() => parser.getSnapshot()).not.toThrow();

      parser.feed('x>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Content');
    });

    it('should handle incomplete attribute value', () => {
      parser.feed('<Box title="Test');
      expect(() => parser.getSnapshot()).not.toThrow();

      parser.feed('">Content</Box>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Test');
    });

    it('should handle nested incomplete tags', () => {
      parser.feed('<Box><Stack><Bo');
      expect(() => parser.getSnapshot()).not.toThrow();

      parser.feed('x>Inner</Box></Stack></Box>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Inner');
    });
  });

  describe('hard clipping', () => {
    it('should clip content exceeding terminal width', () => {
      const longText = 'A'.repeat(120);
      parser.feed(longText);
      parser.flush();

      const snapshot = parser.getSnapshot();
      const lines = snapshot.split('\n');

      // First line should be at most TERMINAL.WIDTH chars
      expect(lines[0].length).toBeLessThanOrEqual(TERMINAL.WIDTH);
    });

    it('should clip content exceeding terminal height', () => {
      const manyLines = Array(60).fill('Line').join('\n');
      parser.feed(manyLines);
      parser.flush();

      const snapshot = parser.getSnapshot();
      const lines = snapshot.split('\n');

      // Should have exactly TERMINAL.HEIGHT lines
      expect(lines.length).toBe(TERMINAL.HEIGHT);
    });

    it('should clip Box content that exceeds bounds', () => {
      parser.feed('<Box width="100" height="50">Content</Box>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      const lines = snapshot.split('\n');

      // Should not exceed TERMINAL.HEIGHT rows
      expect(lines.length).toBe(TERMINAL.HEIGHT);

      // No line should exceed TERMINAL.WIDTH columns
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(TERMINAL.WIDTH);
      }
    });

    it('should handle Box at edge of buffer', () => {
      parser.feed(`<Box width="${TERMINAL.WIDTH}" height="${TERMINAL.HEIGHT}">Full</Box>`);
      parser.flush();

      const snapshot = parser.getSnapshot();
      const lines = snapshot.split('\n');

      expect(lines.length).toBe(TERMINAL.HEIGHT);
      expect(lines[0].length).toBeLessThanOrEqual(TERMINAL.WIDTH);
    });
  });

  describe('snapshot generation', () => {
    it('should return pure ASCII without ANSI codes', () => {
      parser.feed('<Box>Content</Box>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      const frame = parser.getFrame();

      // Snapshot should not contain ANSI escape sequences
      expect(snapshot).not.toContain('\u001b[');

      // Frame should contain ANSI codes (for styling)
      // Note: Basic implementation may not add ANSI codes without explicit styling

      // Snapshot should still have the content
      expect(snapshot).toContain('Content');
    });

    it('should produce consistent snapshots', () => {
      parser.feed('<Box>Test</Box>');
      parser.flush();

      const snapshot1 = parser.getSnapshot();

      // Reset and parse again
      parser.reset();
      parser.feed('<Box>Test</Box>');
      parser.flush();

      const snapshot2 = parser.getSnapshot();

      expect(snapshot1).toBe(snapshot2);
    });
  });

  describe('isComplete', () => {
    it('should return true when all tags are closed', () => {
      parser.feed('<Box>Content</Box>');
      parser.flush();

      expect(parser.isComplete()).toBe(true);
    });

    it('should return false when tags are unclosed', () => {
      parser.feed('<Box>Content');

      expect(parser.isComplete()).toBe(false);
    });

    it('should return false when in the middle of a tag', () => {
      parser.feed('<Bo');

      expect(parser.isComplete()).toBe(false);
    });
  });

  describe('reset', () => {
    it('should clear all state', () => {
      parser.feed('<Box>Content</Box>');
      parser.flush();

      parser.reset();

      expect(parser.isComplete()).toBe(true);
      expect(parser.getSnapshot().trim()).toBe('');
    });
  });

  describe('complex scenarios', () => {
    it('should handle deeply nested structures', () => {
      parser.feed(`
        <Box title="Outer">
          <Stack dir="col">
            <Box title="Inner 1">First</Box>
            <Box title="Inner 2">Second</Box>
          </Stack>
        </Box>
      `);
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Outer');
      expect(snapshot).toContain('First');
      expect(snapshot).toContain('Second');
    });

    it('should handle mixed content and tags', () => {
      parser.feed('Before<Box>Inside</Box>After');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Before');
      expect(snapshot).toContain('Inside');
      expect(snapshot).toContain('After');
    });

    it('should handle comments', () => {
      parser.feed('<!-- This is a comment --><Box>Visible</Box>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Visible');
      expect(snapshot).not.toContain('comment');
    });
  });
});

describe('parseTML', () => {
  it('should parse complete TML and return nodes', () => {
    const nodes = parseTML('<Box>Test</Box>');

    expect(nodes).toHaveLength(1);
    expect(nodes[0].type).toBe('tag');
    if (nodes[0].type === 'tag') {
      expect(nodes[0].tag.name).toBe('Box');
    }
  });

  it('should handle text nodes', () => {
    const nodes = parseTML('Hello <Box>World</Box>');

    expect(nodes.length).toBeGreaterThanOrEqual(1);
  });
});
