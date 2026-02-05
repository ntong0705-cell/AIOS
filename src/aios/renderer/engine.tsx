import React from 'react';
import { Box } from 'ink';
import { render } from 'ink-testing-library';
import { ComponentFactory } from './components';
import type { ScreenDefinition, UIComponent } from '../protocol/schema';
import { logger } from '../bridge/logger';
import { normalizeSnapshot, stripAnsiCodes } from '../lib/grid-utils';

// Canvas dimensions
export const CANVAS_WIDTH = 30;
export const CANVAS_HEIGHT = 20;

// Root canvas component - fixed 30x20 with border
interface AIOSCanvasProps {
  layout: UIComponent;
  title?: string;
}

export function AIOSCanvas({
  layout,
  title,
}: AIOSCanvasProps): React.ReactElement {
  return (
    <Box flexDirection="column" width={CANVAS_WIDTH} height={CANVAS_HEIGHT}>
      <ComponentFactory
        component={layout}
        maxWidth={CANVAS_WIDTH}
        maxHeight={CANVAS_HEIGHT}
      />
    </Box>
  );
}


export function renderToSnapshot(
  screenDef: ScreenDefinition,
  options: { stripAnsi?: boolean } = {}
): string {
  const { stripAnsi = true } = options;

  if (!screenDef || !screenDef.layout) {
    logger.error('renderToSnapshot called with invalid screenDef', {
      screenDef,
    });
    return ' [ SYSTEM ERROR: EMPTY SCREEN ] '.padEnd(
      CANVAS_WIDTH * CANVAS_HEIGHT,
      ' '
    );
  }

  // Render using ink-testing-library
  const { lastFrame } = render(<AIOSCanvas layout={screenDef.layout} />);

  let output = lastFrame() || '';

  // Normalize to exact 30x20 grid
  output = normalizeSnapshot(output, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Strip ANSI codes if requested (for clean ASCII)
  if (stripAnsi) {
    output = stripAnsiCodes(output);
  }

  return output;
}

// Export for testing - renders with ANSI colors intact
export function renderToSnapshotWithColors(
  screenDef: ScreenDefinition
): string {
  return renderToSnapshot(screenDef, { stripAnsi: false });
}

// Re-export ComponentFactory for advanced use cases
export { ComponentFactory };
