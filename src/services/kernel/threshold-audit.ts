/**
 * Failure Threshold Audit Script
 *
 * Validates the three failure thresholds defined in VALIDATION_SPEC.md:
 * 1. Ghosting Test - Warnings persist across turns
 * 2. Bloat Test - Context window efficiency
 * 3. Latency Test - TML rendering performance
 */

import { KernelDiagnostics, logSystemEvent, getDiagnostics } from './diagnostics';
import { ContextScanner, getContextScanner, DEFAULT_MAX_CONTEXT_TOKENS } from './context-audit';
import { StreamingTMLParser } from '@/services/tml/parser';

// ==========================================
// Test Results
// ==========================================

interface ThresholdResult {
  test: string;
  status: 'PASS' | 'FAIL' | 'CRITICAL';
  measured: Record<string, number | string>;
  threshold: Record<string, number | string>;
  recommendation: string;
}

// ==========================================
// Test 1: Ghosting Test
// ==========================================

function runGhostingTest(): ThresholdResult {
  console.log('\n=== GHOSTING TEST (Critical) ===');
  console.log('Simulating 3 consecutive turns with TML_CLIP warnings...\n');

  // Reset diagnostics for clean test
  KernelDiagnostics.reset();
  const diagnostics = getDiagnostics();

  // Simulate 3 consecutive turns with TML_CLIP warnings
  for (let turn = 1; turn <= 3; turn++) {
    console.log(`Turn ${turn}:`);

    // Log a TML_CLIP warning
    logSystemEvent(
      'TML_CLIP',
      `Content clipped at boundary (30,${10 + turn})`,
      'WARN',
      { x: 30, y: 10 + turn, turnId: turn }
    );

    // Read /sys/log via getFormattedLogs()
    const logs = diagnostics.getFormattedLogs();
    console.log(logs);
    console.log('---');
  }

  // Verify warnings are present and not being ignored
  const snapshot = diagnostics.getLogSnapshot(10);
  const allEvents = diagnostics.getAllEvents();

  console.log('\n--- Final Verification ---');
  console.log(`Total events recorded: ${snapshot.totalEvents}`);
  console.log(`TML_CLIP count: ${snapshot.eventCounts.TML_CLIP}`);

  // Check if all 3 warnings persist
  const tmlClipEvents = allEvents.filter(e => e.type === 'TML_CLIP');
  console.log(`TML_CLIP events found: ${tmlClipEvents.length}`);

  // Verify warnings persist across turns (not ghosted)
  const warningsPersist = tmlClipEvents.length === 3;
  const allHaveTurnMetadata = tmlClipEvents.every(e => e.metadata?.turnId !== undefined);

  console.log(`All warnings have turn metadata: ${allHaveTurnMetadata}`);

  // Determine status
  let status: 'PASS' | 'FAIL' | 'CRITICAL';
  let recommendation: string;

  if (warningsPersist && allHaveTurnMetadata) {
    status = 'PASS';
    recommendation = 'Go - All TML_CLIP warnings are properly logged and persist across turns. No ghosting detected.';
  } else if (warningsPersist) {
    status = 'FAIL';
    recommendation = 'No-Go - Warnings persist but metadata is incomplete. Review event logging.';
  } else {
    status = 'CRITICAL';
    recommendation = 'CRITICAL No-Go - Warnings are being ghosted (lost between turns). Immediate refactor required.';
  }

  return {
    test: 'Ghosting Test',
    status,
    measured: {
      tmlClipEvents: tmlClipEvents.length,
      totalEvents: snapshot.totalEvents,
      eventsWithMetadata: tmlClipEvents.filter(e => e.metadata?.turnId !== undefined).length,
    },
    threshold: {
      requiredEvents: 3,
      minPersistence: 3,
    },
    recommendation,
  };
}

// ==========================================
// Test 2: Bloat Test (Context Window)
// ==========================================

function runBloatTest(): ThresholdResult {
  console.log('\n=== BLOAT TEST (Context Window) ===');
  console.log('Testing context efficiency for simple task...\n');

  // Reset scanner for clean test
  ContextScanner.reset();
  const scanner = getContextScanner();

  // Create a simple task (single Box with text)
  const simpleTML = `<Box title="Test">Hello World</Box>`;

  // Simulate a processing cycle
  scanner.startCycle('test-session', 1, 500); // 500 context tokens
  scanner.recordReasoningTokens(100); // Some reasoning
  scanner.recordOutputTokens(simpleTML);
  const metrics = scanner.completeCycle();

  // Calculate ratios
  const outputRatio = metrics.counts.outputTokens / DEFAULT_MAX_CONTEXT_TOKENS;
  const tagEntropy = metrics.tagEntropy;

  console.log('Context Audit Results:');
  console.log(`  Context Tokens: ${metrics.counts.contextTokens}`);
  console.log(`  Reasoning Tokens: ${metrics.counts.reasoningTokens}`);
  console.log(`  Output Tokens: ${metrics.counts.outputTokens}`);
  console.log(`  Tag Tokens: ${metrics.counts.tagTokens}`);
  console.log(`  Visible ASCII: ${metrics.counts.visibleAsciiChars}`);
  console.log(`\nCalculated Metrics:`);
  console.log(`  Window Pressure: ${(metrics.windowPressure * 100).toFixed(2)}%`);
  console.log(`  Reasoning Density: ${metrics.reasoningDensity.toFixed(2)}`);
  console.log(`  Tag Entropy: ${metrics.tagEntropy.toFixed(2)}`);
  console.log(`  Output/Max Ratio: ${(outputRatio * 100).toFixed(2)}%`);

  // Check formatted audit
  console.log('\n--- Formatted Audit ---');
  console.log(scanner.getFormattedAudit());

  // Determine status
  // Threshold: outputTokens / maxContextTokens < 40% for simple tasks
  const BLOAT_THRESHOLD = 0.40;
  const TAG_ENTROPY_THRESHOLD = 0.5;

  let status: 'PASS' | 'FAIL' | 'CRITICAL';
  let recommendation: string;

  const outputEfficient = outputRatio < BLOAT_THRESHOLD;
  const entropyOk = tagEntropy < TAG_ENTROPY_THRESHOLD;

  if (outputEfficient && entropyOk) {
    status = 'PASS';
    recommendation = `Go - Context usage is efficient. Output ratio ${(outputRatio * 100).toFixed(1)}% < ${(BLOAT_THRESHOLD * 100).toFixed(0)}%, Tag entropy ${tagEntropy.toFixed(2)} < ${TAG_ENTROPY_THRESHOLD}.`;
  } else if (!outputEfficient && !entropyOk) {
    status = 'CRITICAL';
    recommendation = `CRITICAL No-Go - Both output ratio ${(outputRatio * 100).toFixed(1)}% and tag entropy ${tagEntropy.toFixed(2)} exceed thresholds. Immediate refactor required.`;
  } else if (!outputEfficient) {
    status = 'FAIL';
    recommendation = `No-Go - Output ratio ${(outputRatio * 100).toFixed(1)}% exceeds ${(BLOAT_THRESHOLD * 100).toFixed(0)}% threshold. Review context window usage.`;
  } else {
    status = 'FAIL';
    recommendation = `No-Go - Tag entropy ${tagEntropy.toFixed(2)} exceeds ${TAG_ENTROPY_THRESHOLD} threshold. Markup may be too heavy.`;
  }

  return {
    test: 'Bloat Test',
    status,
    measured: {
      contextTokens: metrics.counts.contextTokens,
      reasoningTokens: metrics.counts.reasoningTokens,
      outputTokens: metrics.counts.outputTokens,
      tagTokens: metrics.counts.tagTokens,
      visibleAsciiChars: metrics.counts.visibleAsciiChars,
      outputRatio: parseFloat((outputRatio * 100).toFixed(2)),
      tagEntropy: parseFloat(tagEntropy.toFixed(2)),
      windowPressure: parseFloat((metrics.windowPressure * 100).toFixed(2)),
    },
    threshold: {
      maxOutputRatio: BLOAT_THRESHOLD * 100,
      maxTagEntropy: TAG_ENTROPY_THRESHOLD,
    },
    recommendation,
  };
}

// ==========================================
// Test 3: Latency Test (Performance)
// ==========================================

function runLatencyTest(): ThresholdResult {
  console.log('\n=== LATENCY TEST (Performance) ===');
  console.log('Measuring TML rendering time...\n');

  const ITERATIONS = 10;
  const LATENCY_THRESHOLD_MS = 20;

  // Sample TML content to parse
  const tmlContent = `<Box title="Performance Test" width="30" height="10">
  <Color fg="#00FF00">Testing latency</Color>
  <Effect type="blink">Important!</Effect>
</Box>`;

  const times: number[] = [];

  for (let i = 0; i < ITERATIONS; i++) {
    const parser = new StreamingTMLParser();

    const start = performance.now();
    parser.feed(tmlContent);
    parser.flush();
    const end = performance.now();

    const duration = end - start;
    times.push(duration);
    console.log(`Iteration ${i + 1}: ${duration.toFixed(3)}ms`);
  }

  // Calculate statistics
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  const min = Math.min(...times);
  const max = Math.max(...times);
  const sorted = [...times].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];

  console.log('\n--- Statistics ---');
  console.log(`Average: ${avg.toFixed(3)}ms`);
  console.log(`Median: ${median.toFixed(3)}ms`);
  console.log(`Min: ${min.toFixed(3)}ms`);
  console.log(`Max: ${max.toFixed(3)}ms`);

  // Determine status
  let status: 'PASS' | 'FAIL' | 'CRITICAL';
  let recommendation: string;

  if (avg < LATENCY_THRESHOLD_MS) {
    status = 'PASS';
    recommendation = `Go - Average rendering time ${avg.toFixed(2)}ms is below ${LATENCY_THRESHOLD_MS}ms threshold.`;
  } else if (avg < LATENCY_THRESHOLD_MS * 2) {
    status = 'FAIL';
    recommendation = `No-Go - Average rendering time ${avg.toFixed(2)}ms exceeds ${LATENCY_THRESHOLD_MS}ms threshold. Review parser performance.`;
  } else {
    status = 'CRITICAL';
    recommendation = `CRITICAL No-Go - Average rendering time ${avg.toFixed(2)}ms is significantly above ${LATENCY_THRESHOLD_MS}ms threshold. Immediate refactor required.`;
  }

  return {
    test: 'Latency Test',
    status,
    measured: {
      averageMs: parseFloat(avg.toFixed(3)),
      medianMs: parseFloat(median.toFixed(3)),
      minMs: parseFloat(min.toFixed(3)),
      maxMs: parseFloat(max.toFixed(3)),
      iterations: ITERATIONS,
    },
    threshold: {
      maxLatencyMs: LATENCY_THRESHOLD_MS,
    },
    recommendation,
  };
}

// ==========================================
// Main Execution
// ==========================================

export function runThresholdAudit(): ThresholdResult[] {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║       AIOS FAILURE THRESHOLD AUDIT                         ║');
  console.log('║       Validating Ghosting, Bloat, and Latency              ║');
  console.log('╚════════════════════════════════════════════════════════════╝');

  const results: ThresholdResult[] = [
    runGhostingTest(),
    runBloatTest(),
    runLatencyTest(),
  ];

  // Print summary
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║                    AUDIT SUMMARY                           ║');
  console.log('╚════════════════════════════════════════════════════════════╝');

  for (const result of results) {
    const statusIcon = result.status === 'PASS' ? '✓' : result.status === 'FAIL' ? '✗' : '☠';
    console.log(`\n${statusIcon} ${result.test}: ${result.status}`);
    console.log(`  Measured:`, result.measured);
    console.log(`  Threshold:`, result.threshold);
    console.log(`  Recommendation: ${result.recommendation}`);
  }

  // Overall recommendation
  const criticalCount = results.filter(r => r.status === 'CRITICAL').length;
  const failCount = results.filter(r => r.status === 'FAIL').length;
  const passCount = results.filter(r => r.status === 'PASS').length;

  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║                 OVERALL RECOMMENDATION                     ║');
  console.log('╚════════════════════════════════════════════════════════════╝');

  if (criticalCount > 0) {
    console.log('☠ CRITICAL No-Go - One or more tests failed critically.');
    console.log('   Immediate refactor required before proceeding.');
  } else if (failCount > 0) {
    console.log('✗ No-Go - One or more tests failed.');
    console.log('   Review and address issues before proceeding.');
  } else {
    console.log('✓ Go - All tests passed.');
    console.log('   System meets all failure threshold requirements.');
  }

  console.log(`\nResults: ${passCount} PASS, ${failCount} FAIL, ${criticalCount} CRITICAL`);

  return results;
}

// Run if executed directly (Node.js ESM compatibility)
if (typeof process !== 'undefined' && process.argv[1]?.includes('threshold-audit')) {
  runThresholdAudit();
}
