/**
 * TML Handlers for Direct Channel
 *
 * Handles TML simulation and rendering operations for the Direct Channel.
 */

import { simulateTML, renderTML, type RenderResult } from '../../../tml/pipeline';
import type { DryRunReport } from '../../../protocol/core';

export function handleSimulate(params: Record<string, unknown>): DryRunReport {
  const tml = params.tml as string;
  const width = params.width as number | undefined;
  const height = params.height as number | undefined;

  if (!tml) {
    throw new Error('Missing required parameter: tml');
  }

  return simulateTML(tml, { width, height });
}

export function handleRender(params: Record<string, unknown>): RenderResult {
  const tml = params.tml as string;
  const width = params.width as number | undefined;
  const height = params.height as number | undefined;
  const dryRun = params.dryRun as boolean | undefined;

  if (!tml) {
    throw new Error('Missing required parameter: tml');
  }

  return renderTML(tml, { width, height, dryRun });
}
