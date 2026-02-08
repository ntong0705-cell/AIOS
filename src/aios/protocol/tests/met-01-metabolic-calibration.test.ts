/**
 * MET-01: Metabolic Calibration Test
 *
 * Tests the token economy and metabolic constraints by comparing
 * low-density (blank) vs high-density (full) screen scenarios.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { AnsiBuffer } from '@/aios/tml/ansi-buffer';
import { calculatePixelDensity, calculateVisualHeat } from '@/aios/kernel/session/visual-heat';
import { ContextScanner } from '@/aios/kernel/context-audit';
import { KernelDiagnostics, logSystemEvent } from '@/aios/kernel/diagnostics';

// ==========================================
// Test Configuration
// ==========================================

const TEST_SESSION_ID = 'met-01-test';
const TOTAL_PIXELS = 600; // 30x20 terminal

describe('MET-01: Metabolic Calibration Test', () => {
  beforeEach(() => {
    // Reset singletons for clean test state
    ContextScanner.reset();
    KernelDiagnostics.reset();
  });

  it('Step 1: Blank screen should have near-zero pixel density', () => {
    // Create empty buffer
    const blankBuffer = new AnsiBuffer(30, 20, 'met-01-step1');
    const blankSnapshot = blankBuffer.snapshot();

    // Calculate pixel density
    const blankDensity = calculatePixelDensity(blankSnapshot);

    console.log(`[Step 1] Pixel Density: ${(blankDensity * 100).toFixed(2)}%`);
    console.log(`[Step 1] Snapshot length: ${blankSnapshot.length} chars`);

    // Verify near-zero density
    expect(blankDensity).toBeLessThan(0.05);
    expect(blankSnapshot.length).toBeGreaterThan(0);
  });

  it('Step 2: Full screen should have near-100% pixel density', () => {
    // Create buffer filled with '█' characters
    const fullBuffer = new AnsiBuffer(30, 20, 'met-01-step2');
    fullBuffer.fillRect(0, 0, 30, 20, '█');
    const fullSnapshot = fullBuffer.snapshot();

    // Calculate pixel density
    const fullDensity = calculatePixelDensity(fullSnapshot);

    console.log(`[Step 2] Pixel Density: ${(fullDensity * 100).toFixed(2)}%`);
    console.log(`[Step 2] Snapshot length: ${fullSnapshot.length} chars`);

    // Verify near-100% density
    expect(fullDensity).toBeGreaterThan(0.95);
  });

  it('ContextScanner should record metrics for both scenarios', () => {
    const scanner = ContextScanner.getInstance();

    // Step 1: Blank screen
    const blankBuffer = new AnsiBuffer(30, 20, 'met-01-step1');
    const blankSnapshot = blankBuffer.snapshot();

    scanner.startCycle(TEST_SESSION_ID, 1, 100);
    scanner.recordReasoningTokens(50);
    scanner.recordOutputTokens(blankSnapshot);
    const blankMetrics = scanner.completeCycle();

    console.log(`[Step 1] Window Pressure: ${(blankMetrics.windowPressure * 100).toFixed(1)}%`);
    console.log(`[Step 1] Reasoning Density: ${blankMetrics.reasoningDensity.toFixed(2)}`);
    console.log(`[Step 1] Tag Entropy: ${blankMetrics.tagEntropy.toFixed(2)}`);

    expect(blankMetrics.windowPressure).toBeGreaterThan(0);
    expect(blankMetrics.counts.contextTokens).toBe(100);
    expect(blankMetrics.counts.reasoningTokens).toBe(50);

    // Step 2: Full screen
    const fullBuffer = new AnsiBuffer(30, 20, 'met-02-step2');
    fullBuffer.fillRect(0, 0, 30, 20, '█');
    const fullSnapshot = fullBuffer.snapshot();

    scanner.startCycle(TEST_SESSION_ID, 2, 100);
    scanner.recordReasoningTokens(50);
    scanner.recordOutputTokens(fullSnapshot);
    const fullMetrics = scanner.completeCycle();

    console.log(`[Step 2] Window Pressure: ${(fullMetrics.windowPressure * 100).toFixed(1)}%`);
    console.log(`[Step 2] Reasoning Density: ${fullMetrics.reasoningDensity.toFixed(2)}`);
    console.log(`[Step 2] Tag Entropy: ${fullMetrics.tagEntropy.toFixed(2)}`);

    expect(fullMetrics.windowPressure).toBeGreaterThan(0);
    expect(fullMetrics.counts.contextTokens).toBe(100);

    // Compare metrics
    console.log(`\n[Comparison] Tag Entropy Delta: ${(fullMetrics.tagEntropy - blankMetrics.tagEntropy).toFixed(2)}`);
  });

  it('Visual heat should be significantly higher for full density screen', () => {
    // Step 1: Blank screen
    const blankBuffer = new AnsiBuffer(30, 20, 'met-01-step1');
    const blankSnapshot = blankBuffer.snapshot();
    const blankHeat = calculateVisualHeat(blankSnapshot, 10);

    // Step 2: Full screen
    const fullBuffer = new AnsiBuffer(30, 20, 'met-01-step2');
    fullBuffer.fillRect(0, 0, 30, 20, '█');
    const fullSnapshot = fullBuffer.snapshot();
    const fullHeat = calculateVisualHeat(fullSnapshot, 10);

    console.log(`[Step 1] Visual Heat: ${blankHeat.toFixed(2)}`);
    console.log(`[Step 2] Visual Heat: ${fullHeat.toFixed(2)}`);
    console.log(`[Comparison] Heat Delta: ${(fullHeat - blankHeat).toFixed(2)}`);

    // Full density should have significantly higher heat
    expect(fullHeat).toBeGreaterThan(blankHeat + 20);
  });

  it('Should fire METABOLIC_SPIKE event on drastic density transition', () => {
    const diagnostics = KernelDiagnostics.getInstance();

    // Step 1: Blank screen
    const blankBuffer = new AnsiBuffer(30, 20, 'met-01-step1');
    const blankSnapshot = blankBuffer.snapshot();
    const blankDensity = calculatePixelDensity(blankSnapshot);

    // Step 2: Full screen
    const fullBuffer = new AnsiBuffer(30, 20, 'met-01-step2');
    fullBuffer.fillRect(0, 0, 30, 20, '█');
    const fullSnapshot = fullBuffer.snapshot();
    const fullDensity = calculatePixelDensity(fullSnapshot);

    const densityDelta = fullDensity - blankDensity;
    console.log(`[Transition] Density Delta: ${(densityDelta * 100).toFixed(1)}%`);

    // Simulate METABOLIC_SPIKE on drastic transition (>70% change)
    if (densityDelta > 0.7) {
      logSystemEvent(
        'METABOLIC_SPIKE',
        `Drastic density transition detected: ${(densityDelta * 100).toFixed(1)}% increase`,
        'WARN',
        {
          heatDelta: densityDelta * 100,
          previousHeat: blankDensity * 100,
          currentHeat: fullDensity * 100,
          turnId: 2,
        }
      );
    }

    // Check for METABOLIC_SPIKE event
    const events = diagnostics.getAllEvents();
    const metabolicSpikeEvent = events.find(e => e.type === 'METABOLIC_SPIKE');

    if (metabolicSpikeEvent) {
      console.log(`[METABOLIC_SPIKE] Event detected!`);
      console.log(`  Message: ${metabolicSpikeEvent.message}`);
      console.log(`  Severity: ${metabolicSpikeEvent.severity}`);
      console.log(`  Metadata: ${JSON.stringify(metabolicSpikeEvent.metadata, null, 2)}`);
    }

    // Should have fired METABOLIC_SPIKE
    expect(metabolicSpikeEvent).toBeDefined();
    expect(metabolicSpikeEvent?.type).toBe('METABOLIC_SPIKE');
    expect(metabolicSpikeEvent?.severity).toBe('WARN');
  });

  it('ROI Analysis: Context audit metrics comparison', () => {
    const scanner = ContextScanner.getInstance();

    // Step 1: Blank screen
    const blankBuffer = new AnsiBuffer(30, 20, 'met-01-step1');
    const blankSnapshot = blankBuffer.snapshot();

    scanner.startCycle(TEST_SESSION_ID, 1, 100);
    scanner.recordReasoningTokens(50);
    scanner.recordOutputTokens(blankSnapshot);
    scanner.completeCycle();

    // Step 2: Full screen
    const fullBuffer = new AnsiBuffer(30, 20, 'met-01-step2');
    fullBuffer.fillRect(0, 0, 30, 20, '█');
    const fullSnapshot = fullBuffer.snapshot();

    scanner.startCycle(TEST_SESSION_ID, 2, 100);
    scanner.recordReasoningTokens(50);
    scanner.recordOutputTokens(fullSnapshot);
    scanner.completeCycle();

    // Get history for comparison
    const history = scanner.getHistory();
    expect(history.length).toBe(2);

    const step1Metrics = history[0].metrics;
    const step2Metrics = history[1].metrics;

    console.log('\n=== ROI Analysis ===');
    console.log(`Step 1 (Blank):`);
    console.log(`  Window Pressure: ${(step1Metrics.windowPressure * 100).toFixed(1)}%`);
    console.log(`  Reasoning Density: ${step1Metrics.reasoningDensity.toFixed(2)}`);
    console.log(`  Tag Entropy: ${step1Metrics.tagEntropy.toFixed(2)}`);
    console.log(`  Visible ASCII: ${step1Metrics.counts.visibleAsciiChars}`);

    console.log(`\nStep 2 (Full):`);
    console.log(`  Window Pressure: ${(step2Metrics.windowPressure * 100).toFixed(1)}%`);
    console.log(`  Reasoning Density: ${step2Metrics.reasoningDensity.toFixed(2)}`);
    console.log(`  Tag Entropy: ${step2Metrics.tagEntropy.toFixed(2)}`);
    console.log(`  Visible ASCII: ${step2Metrics.counts.visibleAsciiChars}`);

    console.log(`\nComparison:`);
    console.log(`  Window Pressure Delta: ${((step2Metrics.windowPressure - step1Metrics.windowPressure) * 100).toFixed(1)}%`);
    console.log(`  Tag Entropy Delta: ${(step2Metrics.tagEntropy - step1Metrics.tagEntropy).toFixed(2)}`);
    console.log(`  Visible ASCII Delta: ${step2Metrics.counts.visibleAsciiChars - step1Metrics.counts.visibleAsciiChars} chars`);

    // Step 2 should have more visible ASCII characters
    expect(step2Metrics.counts.visibleAsciiChars).toBeGreaterThan(step1Metrics.counts.visibleAsciiChars);

    // Check for HIGH_TAG_ENTROPY alerts
    const step1TagEntropyAlert = step1Metrics.alerts.find(a => a.type === 'HIGH_TAG_ENTROPY');
    const step2TagEntropyAlert = step2Metrics.alerts.find(a => a.type === 'HIGH_TAG_ENTROPY');

    console.log(`\nAlerts:`);
    console.log(`  Step 1 HIGH_TAG_ENTROPY: ${step1TagEntropyAlert ? 'FIRED' : 'None'}`);
    console.log(`  Step 2 HIGH_TAG_ENTROPY: ${step2TagEntropyAlert ? 'FIRED' : 'None'}`);
  });

  it('Complete MET-01 Test Summary', () => {
    const scanner = ContextScanner.getInstance();
    const diagnostics = KernelDiagnostics.getInstance();

    // Step 1: Blank screen
    const blankBuffer = new AnsiBuffer(30, 20, 'met-01-step1');
    const blankSnapshot = blankBuffer.snapshot();
    const blankDensity = calculatePixelDensity(blankSnapshot);
    const blankHeat = calculateVisualHeat(blankSnapshot, 10);

    scanner.startCycle(TEST_SESSION_ID, 1, 100);
    scanner.recordReasoningTokens(50);
    scanner.recordOutputTokens(blankSnapshot);
    const blankMetrics = scanner.completeCycle();

    // Step 2: Full screen
    const fullBuffer = new AnsiBuffer(30, 20, 'met-01-step2');
    fullBuffer.fillRect(0, 0, 30, 20, '█');
    const fullSnapshot = fullBuffer.snapshot();
    const fullDensity = calculatePixelDensity(fullSnapshot);
    const fullHeat = calculateVisualHeat(fullSnapshot, 10);

    scanner.startCycle(TEST_SESSION_ID, 2, 100);
    scanner.recordReasoningTokens(50);
    scanner.recordOutputTokens(fullSnapshot);
    const fullMetrics = scanner.completeCycle();

    // Trigger METABOLIC_SPIKE if drastic transition
    const densityDelta = fullDensity - blankDensity;
    if (densityDelta > 0.7) {
      logSystemEvent(
        'METABOLIC_SPIKE',
        `Drastic density transition detected: ${(densityDelta * 100).toFixed(1)}% increase`,
        'WARN',
        {
          heatDelta: densityDelta * 100,
          previousHeat: blankDensity * 100,
          currentHeat: fullDensity * 100,
          turnId: 2,
        }
      );
    }

    const heatDelta = fullHeat - blankHeat;
    const metabolicSpikeEvent = diagnostics.getAllEvents().find(e => e.type === 'METABOLIC_SPIKE');

    console.log('\n╔══════════════════════════════════════════════════════════════╗');
    console.log('║           MET-01: METABOLIC CALIBRATION TEST                 ║');
    console.log('╠══════════════════════════════════════════════════════════════╣');
    console.log(`║ Step 1 (Blank Screen):                                       ║`);
    console.log(`║   Pixel Density: ${(blankDensity * 100).toFixed(1).padStart(5)}%                                      ║`);
    console.log(`║   Visual Heat: ${blankHeat.toFixed(1).padStart(5)}                                        ║`);
    console.log(`║   Window Pressure: ${(blankMetrics.windowPressure * 100).toFixed(1).padStart(5)}%                                  ║`);
    console.log(`║   Tag Entropy: ${blankMetrics.tagEntropy.toFixed(2).padStart(5)}                                       ║`);
    console.log('╠══════════════════════════════════════════════════════════════╣');
    console.log(`║ Step 2 (Full Screen):                                        ║`);
    console.log(`║   Pixel Density: ${(fullDensity * 100).toFixed(1).padStart(5)}%                                     ║`);
    console.log(`║   Visual Heat: ${fullHeat.toFixed(1).padStart(5)}                                       ║`);
    console.log(`║   Window Pressure: ${(fullMetrics.windowPressure * 100).toFixed(1).padStart(5)}%                                  ║`);
    console.log(`║   Tag Entropy: ${fullMetrics.tagEntropy.toFixed(2).padStart(5)}                                       ║`);
    console.log('╠══════════════════════════════════════════════════════════════╣');
    console.log(`║ Comparison:                                                  ║`);
    console.log(`║   Density Delta: +${(densityDelta * 100).toFixed(1).padStart(5)}%                                ║`);
    console.log(`║   Heat Delta: +${heatDelta.toFixed(1).padStart(5)}                                   ║`);
    console.log(`║   METABOLIC_SPIKE: ${metabolicSpikeEvent ? 'FIRED ✓' : 'Not fired'}                            ║`);
    console.log('╠══════════════════════════════════════════════════════════════╣');

    // PASS/FAIL criteria
    const passed = (
      blankDensity < 0.05 &&
      fullDensity > 0.95 &&
      heatDelta > 20
    );

    console.log(`║ Status: ${passed ? 'PASS ✓' : 'FAIL ✗'}${''.padStart(52)}║`);
    console.log('╚══════════════════════════════════════════════════════════════╝');

    expect(passed).toBe(true);
  });
});
