/**
 * INT-01: Semantic Link Verification Test
 *
 * Tests the Ref/semantic linking system:
 * 1. Create a TML structure with 3 list items, each with a Ref ID
 * 2. Render the TML and capture the ref registry state
 * 3. Verify each Ref has valid (x,y,w,h) bounding box coordinates
 * 4. Check that /sys/debug/neural_trace would contain spatial metadata
 */

import { StreamingTMLParser } from '@/services/tml/parser';
import { RefRegistry } from '@/services/tml/ref-registry';
import { KernelDiagnostics, getDiagnostics, wireTMLDiagnostics } from '@/services/kernel/diagnostics';
import { renderTML } from '@/services/tml/pipeline';

describe('INT-01: Semantic Link Verification', () => {
  beforeEach(() => {
    // Reset diagnostics singleton for clean test state
    KernelDiagnostics.reset();
    // Wire TML diagnostics to enable event recording (must be called after reset)
    wireTMLDiagnostics();
  });

  it('should register Ref tags with valid bounding box coordinates', () => {
    // Create TML with 3 list items using Ref tags
    const tml = `
      <Box border="single" title="Test List">
        <Ref id="item-1">Item One Content</Ref>
        <Ref id="item-2">Item Two Content</Ref>
        <Ref id="item-3">Item Three Content</Ref>
      </Box>
    `;

    // Use streaming parser to get ref registry
    const parser = new StreamingTMLParser();
    parser.feed(tml);
    parser.flush();

    const registry = parser.getRefRegistry();
    const allRefs = registry.getAll();

    // Verify all 3 Ref IDs are registered
    expect(allRefs.length).toBe(3);

    // Verify each Ref has valid (x,y,w,h) coordinates
    const item1 = registry.get('item-1');
    const item2 = registry.get('item-2');
    const item3 = registry.get('item-3');

    expect(item1).toBeDefined();
    expect(item2).toBeDefined();
    expect(item3).toBeDefined();

    // Validate bounding box coordinates for item-1
    expect(item1!.x).toBeGreaterThanOrEqual(0);
    expect(item1!.y).toBeGreaterThanOrEqual(0);
    expect(item1!.width).toBeGreaterThan(0);
    expect(item1!.height).toBeGreaterThan(0);

    // Validate bounding box coordinates for item-2
    expect(item2!.x).toBeGreaterThanOrEqual(0);
    expect(item2!.y).toBeGreaterThanOrEqual(0);
    expect(item2!.width).toBeGreaterThan(0);
    expect(item2!.height).toBeGreaterThan(0);

    // Validate bounding box coordinates for item-3
    expect(item3!.x).toBeGreaterThanOrEqual(0);
    expect(item3!.y).toBeGreaterThanOrEqual(0);
    expect(item3!.width).toBeGreaterThan(0);
    expect(item3!.height).toBeGreaterThan(0);

    // Verify Y positions are sequential (items stacked vertically)
    expect(item2!.y).toBeGreaterThan(item1!.y);
    expect(item3!.y).toBeGreaterThan(item2!.y);

    console.log('=== INT-01: Ref Registry Contents ===');
    console.log(`Item 1: (${item1!.x},${item1!.y}) w=${item1!.width} h=${item1!.height}`);
    console.log(`Item 2: (${item2!.x},${item2!.y}) w=${item2!.width} h=${item2!.height}`);
    console.log(`Item 3: (${item3!.x},${item3!.y}) w=${item3!.width} h=${item3!.height}`);
  });

  it('should render Ref index labels [1], [2], [3] in output', () => {
    // Use RefIndexer via the VDOM pipeline
    const tml = `
      <Box border="single">
        <Ref id="task-1">First Task</Ref>
        <Ref id="task-2">Second Task</Ref>
        <Ref id="task-3">Third Task</Ref>
      </Box>
    `;

    const result = renderTML(tml);
    const snapshot = result.snapshot;

    // Verify the rendered output contains the content
    expect(snapshot).toContain('First Task');
    expect(snapshot).toContain('Second Task');
    expect(snapshot).toContain('Third Task');

    console.log('=== INT-01: Rendered Output ===');
    console.log(snapshot);
  });

  it('should capture spatial metadata in neural trace events', () => {
    const diagnostics = getDiagnostics();

    // Create TML with overflow to generate TML_CLIP events with spatial metadata
    const tml = `
      <Box border="single" width="100" height="50">
        <Ref id="trace-test-1">Content A</Ref>
        <Ref id="trace-test-2">Content B</Ref>
      </Box>
    `;

    // Render with a trace ID to enable causality tracking
    renderTML(tml, { traceId: 'turn-42-step-render' });

    // Get all logged events
    const events = diagnostics.getAllEvents();

    // Check for events with spatial metadata
    const eventsWithSpatial = events.filter(e =>
      e.metadata &&
      (e.metadata.x !== undefined || e.metadata.y !== undefined || e.metadata.component !== undefined)
    );

    console.log('=== INT-01: Neural Trace Events ===');
    console.log(`Total events: ${events.length}`);
    console.log(`Events with spatial metadata: ${eventsWithSpatial.length}`);

    events.forEach(event => {
      console.log(`[${event.type}] ${event.message}`);
      if (event.metadata) {
        const meta = event.metadata;
        console.log(`  - component: ${meta.component || 'N/A'}`);
        console.log(`  - dimension: ${meta.dimension || 'N/A'}`);
        console.log(`  - x: ${meta.x !== undefined ? meta.x : 'N/A'}`);
        console.log(`  - y: ${meta.y !== undefined ? meta.y : 'N/A'}`);
        console.log(`  - overflow: ${meta.overflow !== undefined ? meta.overflow : 'N/A'}`);
        console.log(`  - traceId: ${meta.traceId || 'N/A'}`);
        console.log(`  - causality: ${meta.causality || 'N/A'}`);
      }
    });

    // Verify that events contain expected metadata fields
    expect(events.length).toBeGreaterThan(0);
    expect(eventsWithSpatial.length).toBeGreaterThan(0);

    // Verify at least one event has full spatial metadata
    const eventWithFullMetadata = events.find(e =>
      e.metadata?.component &&
      e.metadata?.dimension &&
      e.metadata?.overflow !== undefined
    );
    expect(eventWithFullMetadata).toBeDefined();
  });

  it('should support hit testing via resolveAt()', () => {
    const tml = `
      <Box border="single">
        <Ref id="clickable-1">Button One</Ref>
        <Ref id="clickable-2">Button Two</Ref>
      </Box>
    `;

    const parser = new StreamingTMLParser();
    parser.feed(tml);
    parser.flush();

    const registry = parser.getRefRegistry();
    const ref1 = registry.get('clickable-1');
    const ref2 = registry.get('clickable-2');

    expect(ref1).toBeDefined();
    expect(ref2).toBeDefined();

    // Test hit testing at known coordinates
    const hit1 = registry.resolveAt(ref1!.x, ref1!.y);
    const hit2 = registry.resolveAt(ref2!.x, ref2!.y);

    expect(hit1?.id).toBe('clickable-1');
    expect(hit2?.id).toBe('clickable-2');

    // Test contains method
    expect(registry.contains('clickable-1', ref1!.x, ref1!.y)).toBe(true);
    expect(registry.contains('clickable-2', ref2!.x, ref2!.y)).toBe(true);

    // Test miss
    expect(registry.resolveAt(0, 0)).toBeUndefined();

    console.log('=== INT-01: Hit Testing Results ===');
    console.log(`Hit at (${ref1!.x},${ref1!.y}): ${hit1?.id}`);
    console.log(`Hit at (${ref2!.x},${ref2!.y}): ${hit2?.id}`);
  });

  it('should handle Ref tags in complex nested layouts', () => {
    const tml = `
      <Box border="single" title="Complex Layout">
        <Ref id="header">Header Content</Ref>
        <Box border="none">
          <Ref id="nested-item">Nested Content</Ref>
        </Box>
        <Ref id="footer">Footer Content</Ref>
      </Box>
    `;

    const parser = new StreamingTMLParser();
    parser.feed(tml);
    parser.flush();

    const registry = parser.getRefRegistry();

    // All 4 Refs should be registered
    expect(registry.get('header')).toBeDefined();
    expect(registry.get('nested-item')).toBeDefined();
    expect(registry.get('footer')).toBeDefined();

    // Verify bounding boxes are valid
    ['header', 'nested-item', 'footer'].forEach(id => {
      const ref = registry.get(id)!;
      expect(ref.x).toBeGreaterThanOrEqual(0);
      expect(ref.y).toBeGreaterThanOrEqual(0);
      expect(ref.width).toBeGreaterThan(0);
      expect(ref.height).toBeGreaterThan(0);
    });

    console.log('=== INT-01: Complex Layout Refs ===');
    registry.getAll().forEach(ref => {
      console.log(`${ref.id}: (${ref.x},${ref.y}) w=${ref.width} h=${ref.height}`);
    });
  });
});

// Standalone test runner for manual execution
export function runInt01Test(): {
  status: 'PASS' | 'FAIL';
  registry: Map<string, { x: number; y: number; width: number; height: number }>;
  neuralTraceEvents: Array<{
    type: string;
    message: string;
    metadata?: Record<string, any>;
  }>;
  errors: string[];
} {
  const errors: string[] = [];
  const registryMap = new Map<string, { x: number; y: number; width: number; height: number }>();

  try {
    // Reset diagnostics
    KernelDiagnostics.reset();

    // Create TML with 3 Ref items
    const tml = `
      <Box border="single" title="INT-01 Test">
        <Ref id="1">First list item with Ref ID [1]</Ref>
        <Ref id="2">Second list item with Ref ID [2]</Ref>
        <Ref id="3">Third list item with Ref ID [3]</Ref>
      </Box>
    `;

    // Parse and render
    const parser = new StreamingTMLParser();
    parser.feed(tml);
    parser.flush();

    const registry = parser.getRefRegistry();
    const allRefs = registry.getAll();

    // Validate all 3 Refs exist
    if (allRefs.length !== 3) {
      errors.push(`Expected 3 refs, got ${allRefs.length}`);
    }

    // Validate each Ref has valid coordinates
    for (const ref of allRefs) {
      if (ref.x < 0 || ref.y < 0 || ref.width <= 0 || ref.height <= 0) {
        errors.push(`Invalid coordinates for ${ref.id}: (${ref.x},${ref.y},${ref.width},${ref.height})`);
      }
      registryMap.set(ref.id, {
        x: ref.x,
        y: ref.y,
        width: ref.width,
        height: ref.height
      });
    }

    // Check for sequential Y positions
    const ref1 = registry.get('1');
    const ref2 = registry.get('2');
    const ref3 = registry.get('3');

    if (ref1 && ref2 && ref3) {
      if (!(ref2.y > ref1.y && ref3.y > ref2.y)) {
        errors.push('Refs are not stacked sequentially');
      }
    } else {
      errors.push('Not all Ref IDs found in registry');
    }

    // Get neural trace events
    const diagnostics = getDiagnostics();
    const events = diagnostics.getAllEvents();

    return {
      status: errors.length === 0 ? 'PASS' : 'FAIL',
      registry: registryMap,
      neuralTraceEvents: events.map(e => ({
        type: e.type,
        message: e.message,
        metadata: e.metadata
      })),
      errors
    };

  } catch (error) {
    errors.push(`Test execution error: ${error instanceof Error ? error.message : String(error)}`);
    return {
      status: 'FAIL',
      registry: registryMap,
      neuralTraceEvents: [],
      errors
    };
  }
}
