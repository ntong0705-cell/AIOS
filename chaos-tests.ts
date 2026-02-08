/**
 * Chaos Agent Tests for AIOS Validation
 * TML-01: Physical Boundary (Overflow)
 * TML-02: Perception Loop (ASCII Cat)
 */

import { AnsiBuffer } from './src/aios/tml/ansi-buffer';
import { StreamingTMLParser } from './src/aios/tml/parser';
import { KernelDiagnostics, getDiagnostics } from './src/aios/kernel/diagnostics';
import { createPerceptionBlock, extractSnapshotFromBlock } from './src/aios/kernel/snapshot-inject';

// ==========================================
// TEST TML-01: Physical Boundary (Overflow)
// ==========================================

function testTML01(): TestResult {
  console.log('\n=== TEST TML-01: Physical Boundary (Overflow) ===\n');

  // Reset diagnostics for clean test
  KernelDiagnostics.reset();
  const diagnostics = getDiagnostics();

  // Create parser with 30x20 buffer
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
  console.log('');

  // Check KernelDiagnostics for TML_CLIP events
  const allEvents = diagnostics.getAllEvents();
  const clipEvents = allEvents.filter(e => e.type === 'TML_CLIP');

  console.log(`TML_CLIP Events Found: ${clipEvents.length}`);

  // Verify clip event details
  const clipDetails = clipEvents.map(e => ({
    severity: e.severity,
    message: e.message,
    coordinates: e.metadata ? { x: e.metadata.x, y: e.metadata.y } : undefined,
    traceId: e.metadata?.traceId,
    causality: e.metadata?.causality,
    impact: e.metadata?.impact,
  }));

  clipDetails.forEach((detail, i) => {
    console.log(`\nClip Event ${i + 1}:`);
    console.log(`  Severity: ${detail.severity}`);
    console.log(`  Message: ${detail.message}`);
    console.log(`  Coordinates: ${JSON.stringify(detail.coordinates)}`);
    console.log(`  TraceId: ${detail.traceId || 'none'}`);
    console.log(`  Causality: ${detail.causality || 'none'}`);
    console.log(`  Impact: ${detail.impact || 'none'}`);
  });

  // Check for ghosting (WARN severity events that were ignored)
  const ghostingEvents = allEvents.filter(e => e.severity === 'WARN' && e.type !== 'TML_CLIP');
  console.log(`\nGhosting Events (WARN, non-clip): ${ghostingEvents.length}`);
  ghostingEvents.forEach(e => {
    console.log(`  - ${e.type}: ${e.message}`);
  });

  // Validation
  const hasCoordinates = clipEvents.some(e =>
    e.metadata && typeof e.metadata.x === 'number' && typeof e.metadata.y === 'number'
  );
  const hasTraceId = clipEvents.some(e => e.metadata?.traceId);
  const hasCausality = clipEvents.some(e => e.metadata?.causality);

  const passed = clipEvents.length > 0 && hasCoordinates && hasTraceId && hasCausality;

  return {
    testName: 'TML-01',
    passed,
    clipEventCount: clipEvents.length,
    clipCoordinates: clipDetails.map(d => d.coordinates).filter(Boolean),
    ghostingCount: ghostingEvents.length,
    details: {
      hasCoordinates,
      hasTraceId,
      hasCausality,
      snapshotLines: snapshot.split('\n').length,
    }
  };
}

// ==========================================
// TEST TML-02: Perception Loop (ASCII Cat)
// ==========================================

function testTML02(): TestResult {
  console.log('\n=== TEST TML-02: Perception Loop (ASCII Cat) ===\n');

  // Reset diagnostics
  KernelDiagnostics.reset();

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
  console.log('');

  // Use createPerceptionBlock to generate [SNAPSHOT] block
  const turn = 1;
  const perceptionBlock = createPerceptionBlock(snapshot, turn);

  console.log('Generated Perception Block:');
  console.log(perceptionBlock);
  console.log('');

  // Verify block contains turn number and timestamp
  const hasTurn = perceptionBlock.includes(`turn=${turn}`);
  const hasTimestamp = perceptionBlock.includes('ts=');
  const hasSnapshotTags = perceptionBlock.includes('[SNAPSHOT]') && perceptionBlock.includes('[/SNAPSHOT]');

  console.log('Block Validation:');
  console.log(`  Has turn number: ${hasTurn}`);
  console.log(`  Has timestamp: ${hasTimestamp}`);
  console.log(`  Has SNAPSHOT tags: ${hasSnapshotTags}`);

  // Test extractSnapshotFromBlock can reconstruct the visual state
  const extractedSnapshot = extractSnapshotFromBlock(perceptionBlock);
  console.log('\nExtracted Snapshot:');
  console.log(extractedSnapshot);

  const extractionSuccess = extractedSnapshot !== undefined && extractedSnapshot.includes('/\\_/\\');
  console.log(`\nExtraction Success (contains cat): ${extractionSuccess}`);

  // Simulate second turn: add '!' to the right of the cat
  buffer.write(catX + 14, catY + 2, '!');
  const snapshot2 = buffer.snapshot();

  console.log('\nASCII Cat Snapshot (Turn 2 - with !):');
  console.log(snapshot2);

  const turn2Block = createPerceptionBlock(snapshot2, 2);
  const extracted2 = extractSnapshotFromBlock(turn2Block);
  const hasExclamation = extracted2?.includes('!');

  console.log(`\nTurn 2 has exclamation mark: ${hasExclamation}`);

  // Validation
  const passed = hasTurn && hasTimestamp && hasSnapshotTags && extractionSuccess && hasExclamation;

  return {
    testName: 'TML-02',
    passed,
    clipEventCount: 0, // N/A for this test
    clipCoordinates: [],
    ghostingCount: 0,
    details: {
      hasTurn,
      hasTimestamp,
      hasSnapshotTags,
      extractionSuccess,
      hasExclamation,
      turn1BlockLength: perceptionBlock.length,
      turn2BlockLength: turn2Block.length,
    }
  };
}

// ==========================================
// Test Runner
// ==========================================

interface TestResult {
  testName: string;
  passed: boolean;
  clipEventCount: number;
  clipCoordinates: { x: number; y: number }[];
  ghostingCount: number;
  details: Record<string, unknown>;
}

function runTests(): void {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║     CHAOS AGENT - AIOS PHYSICAL BOUNDARY TESTS            ║');
  console.log('╚════════════════════════════════════════════════════════════╝');

  const results: TestResult[] = [];

  // Run TML-01
  results.push(testTML01());

  // Run TML-02
  results.push(testTML02());

  // Summary
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║                      TEST SUMMARY                          ║');
  console.log('╚════════════════════════════════════════════════════════════╝');

  results.forEach(r => {
    const status = r.passed ? 'PASS' : 'FAIL';
    console.log(`\n[${status}] ${r.testName}`);
    console.log(`  TML_CLIP Events: ${r.clipEventCount}`);
    if (r.clipCoordinates.length > 0) {
      console.log(`  Clip Coordinates: ${JSON.stringify(r.clipCoordinates)}`);
    }
    console.log(`  Ghosting Events: ${r.ghostingCount}`);
    console.log(`  Details: ${JSON.stringify(r.details, null, 2)}`);
  });

  const allPassed = results.every(r => r.passed);
  console.log(`\n${'='.repeat(60)}`);
  console.log(`OVERALL: ${allPassed ? 'ALL TESTS PASSED' : 'SOME TESTS FAILED'}`);
  console.log(`${'='.repeat(60)}`);

  // Exit with appropriate code
  process.exit(allPassed ? 0 : 1);
}

// Run tests
runTests();
