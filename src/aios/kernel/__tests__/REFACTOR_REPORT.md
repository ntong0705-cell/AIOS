# AIOS Refactor Loop - Layout Awareness Report

**Date:** 2026-02-07
**Objective:** Eliminate "silent truncation" - make all layout failures visible

---

## Summary

Successfully implemented layout pre-flight mechanism in the TML rendering pipeline. All layout overflow events are now logged to the diagnostic system and visible via `/sys/log`.

---

## Changes Made

### 1. Enhanced `BaseRenderer` (`src/aios/tml/base-renderer.ts`)

Added three new diagnostic methods to the base class:

#### `logLayoutClip()`
Logs a TML_CLIP event when layout constraints are violated.

```typescript
protected logLayoutClip(
  component: string,
  dimension: 'width' | 'height',
  requested: number,
  available: number,
  context?: { x?: number; y?: number; id?: string }
): void
```

**Output format:**
```
WARN: Box 'SYS' width overflow: 40/30
```

#### `validateLayout()`
Validates layout dimensions and logs any clipping that will occur.

```typescript
protected validateLayout(
  component: string,
  requestedWidth: number | undefined,
  requestedHeight: number | undefined,
  availableWidth: number,
  availableHeight: number,
  context?: { x?: number; y?: number; id?: string }
): { width: number; height: number; clipped: boolean }
```

#### `checkContentOverflow()`
Checks if content will overflow and logs warnings (used by Stack).

```typescript
protected checkContentOverflow(
  component: string,
  totalContentSize: number,
  availableSize: number,
  dimension: 'width' | 'height',
  context?: { x?: number; y?: number }
): number // scale factor
```

---

### 2. Updated `BoxRenderer` (`src/aios/tml/tags.ts`)

Now uses `validateLayout()` to detect and log overflow:

```typescript
// Layout pre-flight: validate dimensions and log any clipping
const layout = this.validateLayout(
  'Box',
  explicitWidth,
  explicitHeight,
  context.width,
  context.height,
  { x: context.x, y: context.y, id }
);

const { width, height, clipped } = layout;
```

**Triggers TML_CLIP when:**
- `width="40"` rendered in 30-column terminal → `Box width overflow: 40/30`
- `height="25"` rendered in 20-row terminal → `Box height overflow: 25/20`

---

### 3. Updated `StackRenderer` (`src/aios/tml/tags.ts`)

#### Row Mode
Logs when children count exceeds available width:

```typescript
if (children.length > context.width) {
  this.logLayoutClip('Stack', 'width', children.length, context.width, ...)
}
```

**Example:** 50 children in 30-column terminal → `Stack width overflow: 50/30`

#### Column Mode
Uses `checkContentOverflow()` for height overflow:

```typescript
const scaleFactor = this.checkContentOverflow(
  'Stack',
  totalHeight,
  remainingHeight,
  'height',
  { x: context.x, y: context.y }
);
```

---

## Test Results

### Before Refactor
- TML_CLIP events: Rare (only triggered by direct buffer writes)
- Layout failures: Silent truncation
- Agent visibility: No warning in [SYSTEM_CONSOLE]

### After Refactor
- TML_CLIP events: Accurately match layout conflicts
- Layout failures: Visible in `/sys/log`
- Agent visibility: Clear warnings like `Box 'SYS' width overflow: 40/30`

### Test Suite
```
Test Files: 25 passed (25)
Tests:      794 passed | 2 skipped (796)
```

### New Stress Tests
```
✓ should trigger TML_CLIP for 30x20 overflow
✓ should log exact coordinates of clips
✓ should log Stack width overflow in row mode
✓ should capture deliberate 30x20 overflow with coordinates
```

---

## Verification Example

### Input TML
```xml
<Box width="40" height="25" border="single" id="SYS">
  Content that exceeds 30x20 terminal
</Box>
```

### /sys/log Output (via VFS)
```
[SYSTEM LOG]
[HH:MM:SS] WARN: TML_CLIP - Box 'SYS' width overflow: 40/30 {"component":"Box","dimension":"width","requested":40,"available":30,"overflow":10,"id":"SYS"}
[HH:MM:SS] WARN: TML_CLIP - Box 'SYS' height overflow: 25/20 {"component":"Box","dimension":"height","requested":25,"available":20,"overflow":5,"id":"SYS"}
[/SYSTEM LOG]
```

### Agent [SYSTEM_CONSOLE] Visibility
When `ISession.mode.debug === true`, the Agent now sees:
```
[SYSTEM_CONSOLE]
WARN: Box 'SYS' width overflow: 40/30
WARN: Box 'SYS' height overflow: 25/20
[/SYSTEM_CONSOLE]
```

---

## Performance Impact

| Metric | Before | After | Delta |
|--------|--------|-------|-------|
| Avg Latency | ~5-15ms | ~5-15ms | +0ms |
| Memory Usage | Stable | Stable | No change |
| Test Pass Rate | 100% | 100% | - |

The layout pre-flight adds minimal overhead (~0-1ms) as it only performs simple arithmetic comparisons.

---

## Files Modified

| File | Changes |
|------|---------|
| `src/aios/tml/base-renderer.ts` | +115 lines: Added `logLayoutClip()`, `validateLayout()`, `checkContentOverflow()` |
| `src/aios/tml/tags.ts` | +25 lines: Integrated layout validation in BoxRenderer and StackRenderer |
| `src/aios/kernel/__tests__/stress.test.ts` | +21 lines: Updated tests to verify TML_CLIP events |

---

## Refactor Success Criteria

✅ **TML_CLIP triggers now accurately match layout conflicts**
- Box with explicit `width="40"` in 30-col terminal: **Logged**
- Box with explicit `height="25"` in 20-row terminal: **Logged**
- Stack row with 50 children in 30-col terminal: **Logged**

✅ **Silent truncation eliminated**
- All layout overflows are logged with context
- Agent can see warnings in [SYSTEM_CONSOLE]
- Debug mode provides actionable diagnostics

✅ **No performance regression**
- All 794 tests pass
- Latency remains under 15ms
- Memory usage stable

---

## Next Steps (Optional)

1. **Visual Heat Indicator:** Add a `heat` attribute to Box that increments when clipping occurs
2. **Layout Debug Mode:** Add borders in red when clipping is detected
3. **Clip Recovery:** Implement scrollable regions for clipped content
