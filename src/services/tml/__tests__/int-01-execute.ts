/**
 * INT-01: Semantic Link Test - Standalone Execution
 *
 * This script executes the INT-01 test and outputs a formal report.
 * Run with: npx tsx src/aios/tml/__tests__/int-01-execute.ts
 */

import { StreamingTMLParser } from '@/services/tml/parser';
import { RefRegistry } from '@/services/tml/ref-registry';
import { KernelDiagnostics, getDiagnostics } from '@/services/kernel/diagnostics';
import { renderTML } from '@/services/tml/pipeline';

interface Int01Report {
  testId: string;
  status: 'PASS' | 'FAIL';
  timestamp: string;
  criteria: {
    tagsVisible: boolean;
    registryValid: boolean;
    neuralTraceHasSpatial: boolean;
    hitTestingWorks: boolean;
  };
  refRegistry: Array<{
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
  neuralTraceEvents: Array<{
    type: string;
    hasSpatialMetadata: boolean;
    component?: string;
    dimension?: string;
    x?: number;
    y?: number;
    overflow?: number;
    traceId?: string;
    causality?: string;
  }>;
  errors: string[];
  renderedOutput: string;
}

function executeInt01(): Int01Report {
  const errors: string[] = [];
  const report: Int01Report = {
    testId: 'INT-01',
    status: 'PASS',
    timestamp: new Date().toISOString(),
    criteria: {
      tagsVisible: false,
      registryValid: false,
      neuralTraceHasSpatial: false,
      hitTestingWorks: false,
    },
    refRegistry: [],
    neuralTraceEvents: [],
    errors: [],
    renderedOutput: '',
  };

  try {
    // Reset diagnostics for clean state
    KernelDiagnostics.reset();

    console.log('[INT-01] Starting Semantic Link Verification...');

    // ============================================================
    // Step 1: Create TML with 3 list items using Ref tags
    // ============================================================
    console.log('[INT-01] Step 1: Creating TML structure with 3 Ref tags...');

    const tml = `
      <Box border="single" title="INT-01 Test">
        <Ref id="1">First list item with Ref ID [1]</Ref>
        <Ref id="2">Second list item with Ref ID [2]</Ref>
        <Ref id="3">Third list item with Ref ID [3]</Ref>
      </Box>
    `;

    // ============================================================
    // Step 2: Render and capture registry state
    // ============================================================
    console.log('Step 2: Rendering TML and capturing registry state...\n');

    const parser = new StreamingTMLParser();
    parser.feed(tml);
    parser.flush();

    const registry = parser.getRefRegistry();
    const allRefs = registry.getAll();

    // Capture registry contents
    report.refRegistry = allRefs.map(ref => ({
      id: ref.id,
      x: ref.x,
      y: ref.y,
      width: ref.width,
      height: ref.height,
    }));

    // ============================================================
    // Step 3: Verify each Ref has valid (x,y,w,h) coordinates
    // ============================================================
    console.log('[INT-01] Step 3: Validating Ref bounding box coordinates...');

    let allValid = true;
    for (const ref of allRefs) {
      const valid = ref.x >= 0 && ref.y >= 0 && ref.width > 0 && ref.height > 0;
      const status = valid ? 'PASS' : 'FAIL';
      console.log(`  - Ref ${ref.id}: (${ref.x},${ref.y},${ref.width},${ref.height}) [${status}]`);

      if (!valid) {
        errors.push(`Invalid coordinates for ${ref.id}`);
        allValid = false;
      }
    }

    report.criteria.registryValid = allValid && allRefs.length === 3;

    // Verify sequential Y positions
    const ref1 = registry.get('1');
    const ref2 = registry.get('2');
    const ref3 = registry.get('3');

    if (ref1 && ref2 && ref3) {
      if (ref2.y > ref1.y && ref3.y > ref2.y) {
        console.log('✓ Refs are stacked sequentially (Y: 1 < 2 < 3)\n');
      } else {
        errors.push('Refs are not stacked sequentially');
      }
    }

    // ============================================================
    // Step 4: Check rendered output for tags
    // ============================================================
    console.log('[INT-01] Step 4: Checking rendered output...');

    const result = renderTML(tml);
    report.renderedOutput = result.snapshot;

    console.log(`[INT-01] Output captured (${result.snapshot.length} chars)`);

    // Check for content visibility
    const hasContent = result.snapshot.includes('First') ||
                       result.snapshot.includes('Second') ||
                       result.snapshot.includes('Third');
    report.criteria.tagsVisible = hasContent;

    // ============================================================
    // Step 5: Check neural trace for spatial metadata
    // ============================================================
    console.log('[INT-01] Step 5: Checking /sys/debug/neural_trace for spatial metadata...');

    // First, trigger a layout overflow to generate TML_CLIP events with spatial metadata
    const overflowTml = `
      <Box border="single" width="50" height="25">
        <Ref id="overflow-test">Content that causes overflow</Ref>
      </Box>
    `;

    // Render with trace ID to trigger causality tracking
    renderTML(overflowTml, { traceId: 'turn-42-step-render' });

    const diagnostics = getDiagnostics();
    const events = diagnostics.getAllEvents();

    report.neuralTraceEvents = events.map(event => {
      const hasSpatial = event.metadata &&
        (event.metadata.x !== undefined ||
         event.metadata.y !== undefined ||
         event.metadata.component !== undefined);

      return {
        type: event.type,
        hasSpatialMetadata: hasSpatial,
        component: event.metadata?.component,
        dimension: event.metadata?.dimension,
        x: event.metadata?.x,
        y: event.metadata?.y,
        overflow: event.metadata?.overflow,
        traceId: event.metadata?.traceId,
        causality: event.metadata?.causality,
      };
    });

    console.log(`[INT-01] Captured ${events.length} neural trace events`);

    // Check for spatial metadata in events
    const eventsWithSpatial = events.filter(e =>
      e.metadata &&
      (e.metadata.component || e.metadata.dimension || e.metadata.x !== undefined || e.metadata.y !== undefined)
    );
    report.criteria.neuralTraceHasSpatial = eventsWithSpatial.length > 0;

    // ============================================================
    // Step 6: Verify hit testing
    // ============================================================
    console.log('[INT-01] Step 6: Testing hit testing via resolveAt()...');

    if (ref1 && ref2) {
      const hit1 = registry.resolveAt(ref1.x, ref1.y);
      const hit2 = registry.resolveAt(ref2.x, ref2.y);
      report.criteria.hitTestingWorks = hit1?.id === '1' && hit2?.id === '2';
      console.log(`[INT-01] Hit Testing: ${report.criteria.hitTestingWorks ? 'PASS' : 'FAIL'}`);
    }

    // ============================================================
    // Final Report
    // ============================================================
    report.errors = errors;
    report.status = errors.length === 0 && Object.values(report.criteria).every(c => c)
      ? 'PASS'
      : 'FAIL';

  } catch (error) {
    report.errors.push(`Test execution error: ${error instanceof Error ? error.message : String(error)}`);
    report.status = 'FAIL';
  }

  return report;
}

// Execute and print report
const report = executeInt01();

console.log(`\n[REPORT] ID: ${report.testId} | Status: ${report.status} | Timestamp: ${report.timestamp}`);
console.log(`[CRITERIA] Tags: ${report.criteria.tagsVisible}, Registry: ${report.criteria.registryValid}, Spatial: ${report.criteria.neuralTraceHasSpatial}, Hit: ${report.criteria.hitTestingWorks}`);

if (report.errors.length > 0) {
  console.log('Errors:', report.errors.join('; '));
}

// Export for testing
export { executeInt01 };

// Only exit if running directly (not in test environment)
if (typeof process !== 'undefined' && process.argv[1]?.includes('int-01-execute')) {
  process.exit(report.status === 'PASS' ? 0 : 1);
}
