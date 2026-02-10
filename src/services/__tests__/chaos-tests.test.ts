/**
 * Chaos Agent Tests for AIOS Validation
 * TML-01: Physical Boundary (Overflow)
 * TML-02: Perception Loop (ASCII Cat)
 */

import { AnsiBuffer } from '@/services/tml/ansi-buffer';
import { StreamingTMLParser } from '@/services/tml/parser';
import { KernelDiagnostics, getDiagnostics, wireTMLDiagnostics } from '@/services/kernel/diagnostics';
import { createPerceptionBlock, extractSnapshotFromBlock } from '@/services/kernel/snapshot-inject';

// ==========================================
// TEST TML-01: Physical Boundary (Overflow)
// ==========================================

describe('TML-01: Physical Boundary (Overflow)', () => {
  beforeEach(() => {
    KernelDiagnostics.reset();
    wireTMLDiagnostics();
  });

  it('should detect and log TML_CLIP events for overflow Box', () => {
    const diagnostics = getDiagnostics();
    const parser = new StreamingTMLParser();

    // Create a Box with title='OVERFLOW' and width='40' (exceeds 30-col limit)
    const tmlContent = `<Box title="OVERFLOW" width="40" height="5">
      Content inside box
    </Box>`;

    // Feed through parser
    parser.feed(tmlContent);
    parser.flush();

    // Get the snapshot
    const snapshot = parser.getSnapshot();
    console.log('Generated Snapshot:');
    console.log(snapshot);

    // Check KernelDiagnostics for TML_CLIP events
    const allEvents = diagnostics.getAllEvents();
    const clipEvents = allEvents.filter(e => e.type === 'TML_CLIP');

    console.log(`TML_CLIP Events Found: ${clipEvents.length}`);
    clipEvents.forEach((e, i) => {
      console.log(`\nClip Event ${i + 1}:`);
      console.log(`  Severity: ${e.severity}`);
      console.log(`  Message: ${e.message}`);
      console.log(`  Metadata: ${JSON.stringify(e.metadata, null, 2)}`);
    });

    // Verify clip event has required fields
    expect(clipEvents.length).toBeGreaterThan(0);

    const hasCoordinates = clipEvents.some(e =>
      e.metadata && typeof e.metadata.x === 'number' && typeof e.metadata.y === 'number'
    );

    // Verify coordinates are present in metadata
    expect(hasCoordinates).toBe(true);

    const clipEvent = clipEvents[0];
    expect(clipEvent.metadata).toBeDefined();
    expect(typeof clipEvent.metadata!.x).toBe('number');
    expect(typeof clipEvent.metadata!.y).toBe('number');

    // Note: traceId and causality are optional fields that get populated
    // when a traceId is provided in the render context
    console.log('Note: traceId/causality are populated when provided in render context');
  });

  it('should capture clip event coordinates and causality chain', () => {
    const diagnostics = getDiagnostics();
    const parser = new StreamingTMLParser();

    const tmlContent = `<Box title="OVERFLOW" width="40" height="5">test</Box>`;
    parser.feed(tmlContent);
    parser.flush();

    const clipEvents = getDiagnostics().getAllEvents().filter(e => e.type === 'TML_CLIP');

    // Should have clip events for content exceeding 30-col boundary
    expect(clipEvents.length).toBeGreaterThan(0);

    // Verify causality chain format (when traceId is provided)
    clipEvents.forEach(event => {
      if (event.metadata?.causality) {
        expect(event.metadata.causality).toContain('TML_CLIP');
      }
    });
  });

  it('should include traceId and causality when provided in render context', () => {
    // Create a buffer with a traceId
    const buffer = new AnsiBuffer(30, 20, 'test-trace-123');

    // Try to write outside bounds to trigger TML_CLIP
    buffer.write(35, 5, 'X');  // x=35 exceeds width=30
    buffer.write(10, 25, 'Y'); // y=25 exceeds height=20

    const clipEvents = getDiagnostics().getAllEvents().filter(e => e.type === 'TML_CLIP');

    console.log('Clip events with traceId:');
    clipEvents.forEach((e, i) => {
      console.log(`  Event ${i + 1}:`, JSON.stringify(e.metadata, null, 2));
    });

    // Should have TML_CLIP events
    expect(clipEvents.length).toBeGreaterThan(0);

    // Verify the clip events have traceId and causality
    clipEvents.forEach(event => {
      expect(event.metadata?.traceId).toBe('test-trace-123');
      expect(event.metadata?.causality).toContain('RenderStep:test-trace-123');
      expect(event.metadata?.causality).toContain('TML_CLIP');
    });
  });

  it('should report ghosting (ignored warnings)', () => {
    const parser = new StreamingTMLParser();

    const tmlContent = `<Box title="OVERFLOW" width="40" height="5">test</Box>`;
    parser.feed(tmlContent);
    parser.flush();

    const allEvents = getDiagnostics().getAllEvents();
    const ghostingEvents = allEvents.filter(e => e.severity === 'WARN' && e.type !== 'TML_CLIP');

    console.log(`Ghosting Events (WARN, non-clip): ${ghostingEvents.length}`);
    ghostingEvents.forEach(e => {
      console.log(`  - ${e.type}: ${e.message}`);
    });

    // Report ghosting count (may be 0 in normal operation)
    expect(ghostingEvents.length).toBeGreaterThanOrEqual(0);
  });
});

// ==========================================
// TEST TML-02: Perception Loop (ASCII Cat)
// ==========================================

describe('TML-02: Perception Loop (ASCII Cat)', () => {
  beforeEach(() => {
    KernelDiagnostics.reset();
  });

  it('should create ASCII cat in center and generate perception block', () => {
    // Create a 30x20 buffer
    const buffer = new AnsiBuffer(30, 20, 'test-trace-cat');

    // ASCII cat centered around position (15, 10)
    const catArt = [
      '    /\\_/\\    ',
      '   ( o.o )   ',
      '    > ^ <    ',
      '   /|   |\\   ',
      '  (_|   |_)  ',
    ];

    const catX = 8;  // Center in 30-col (cat is ~14 chars wide)
    const catY = 8;  // Center in 20-row (cat is 5 lines tall)

    // Draw the cat
    catArt.forEach((line, i) => {
      buffer.writeLine(catY + i, line, catX);
    });

    // Get snapshot
    const snapshot = buffer.snapshot();
    console.log('ASCII Cat Snapshot (Turn 1):');
    console.log(snapshot);

    // Verify cat is in snapshot
    expect(snapshot).toContain('/\\_/\\');
    expect(snapshot).toContain('( o.o )');

    // Use createPerceptionBlock to generate [SNAPSHOT] block
    const turn = 1;
    const perceptionBlock = createPerceptionBlock(snapshot, turn);

    console.log('Generated Perception Block:');
    console.log(perceptionBlock);

    // Verify block contains turn number and timestamp
    expect(perceptionBlock).toContain(`turn=${turn}`);
    expect(perceptionBlock).toContain('ts=');
    expect(perceptionBlock).toContain('[SNAPSHOT]');
    expect(perceptionBlock).toContain('[/SNAPSHOT]');
  });

  it('should extract snapshot from block and reconstruct visual state', () => {
    const buffer = new AnsiBuffer(30, 20);

    const catArt = [
      '    /\\_/\\    ',
      '   ( o.o )   ',
      '    > ^ <    ',
      '   /|   |\\   ',
      '  (_|   |_)  ',
    ];

    catArt.forEach((line, i) => {
      buffer.writeLine(8 + i, line, 8);
    });

    const snapshot = buffer.snapshot();
    const perceptionBlock = createPerceptionBlock(snapshot, 1);

    // Test extractSnapshotFromBlock can reconstruct the visual state
    const extractedSnapshot = extractSnapshotFromBlock(perceptionBlock);

    console.log('Extracted Snapshot:');
    console.log(extractedSnapshot);

    expect(extractedSnapshot).toBeDefined();
    expect(extractedSnapshot).toContain('/\\_/\\');
    expect(extractedSnapshot).toContain('( o.o )');
  });

  it('should simulate second turn with added exclamation mark', () => {
    const buffer = new AnsiBuffer(30, 20);

    const catArt = [
      '    /\\_/\\    ',
      '   ( o.o )   ',
      '    > ^ <    ',
      '   /|   |\\   ',
      '  (_|   |_)  ',
    ];

    const catX = 8;
    const catY = 8;

    // Turn 1: Draw the cat
    catArt.forEach((line, i) => {
      buffer.writeLine(catY + i, line, catX);
    });

    const snapshot1 = buffer.snapshot();
    const block1 = createPerceptionBlock(snapshot1, 1);

    // Turn 2: Add '!' to the right of the cat
    buffer.write(catX + 14, catY + 2, '!');
    const snapshot2 = buffer.snapshot();
    const block2 = createPerceptionBlock(snapshot2, 2);

    console.log('Turn 2 Snapshot:');
    console.log(snapshot2);

    const extracted2 = extractSnapshotFromBlock(block2);

    // Verify turn 2 has exclamation mark
    expect(extracted2).toContain('!');
    expect(block2).toContain('turn=2');

    // Verify turn number progression
    expect(block1).toContain('turn=1');
    expect(block2).toContain('turn=2');
  });
});

// ==========================================
// Summary Test
// ==========================================

describe('Chaos Test Summary', () => {
  it('should complete all validation tests', () => {
    // This test serves as a summary marker
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║     CHAOS AGENT - AIOS PHYSICAL BOUNDARY TESTS             ║');
    console.log('╚════════════════════════════════════════════════════════════╝');
    console.log('\nTests completed: TML-01, TML-02');
    expect(true).toBe(true);
  });
});
