/**
 * Render Pipeline Steps
 *
 * Individual, composable steps for the rendering pipeline.
 * Each step is a pure function that transforms the output.
 */

import type { RendererConfig } from './renderer-config';
import { GlitchOverlay } from './components';
import { cropToDimensions } from './utils';
import { stripAnsiSequences } from './ansi-stripper';

/** Pipeline context passed between steps */
export interface PipelineContext {
  output: string;
  config: RendererConfig;
}

/** Pipeline step function type */
export type PipelineStep = (context: PipelineContext) => PipelineContext;

/**
 * Strip ANSI cursor movement sequences from output.
 */
export const stripAnsiStep: PipelineStep = ({ output, config }) => ({
  output: stripAnsiSequences(output),
  config,
});

/**
 * Apply glitch overlay if session has heat/energy issues.
 */
export const applyGlitchStep: PipelineStep = ({ output, config }) => {
  if (!config.session) {
    return { output, config };
  }

  const { energy, heat } = config.session.metabolism;
  if (heat <= 80 && energy >= 20) {
    return { output, config };
  }

  return {
    output: GlitchOverlay.apply(output, config.width, config.height, heat, energy),
    config,
  };
};

/**
 * Crop output to fixed dimensions.
 */
export const cropDimensionsStep: PipelineStep = ({ output, config }) => ({
  output: cropToDimensions(output, config.width, config.height),
  config,
});

/**
 * Ensure output ends with newline for terminal compatibility.
 */
export const ensureNewlineStep: PipelineStep = ({ output, config }) => ({
  output: output.endsWith('\n') ? output : output + '\n',
  config,
});

/** Default pipeline steps in execution order */
export const DEFAULT_PIPELINE: PipelineStep[] = [
  stripAnsiStep,
  applyGlitchStep,
  cropDimensionsStep,
  ensureNewlineStep,
];

/**
 * Execute pipeline steps sequentially.
 */
export function executePipeline(
  initialOutput: string,
  config: RendererConfig,
  steps: PipelineStep[] = DEFAULT_PIPELINE
): string {
  const finalContext = steps.reduce(
    (ctx, step) => step(ctx),
    { output: initialOutput, config }
  );
  return finalContext.output;
}
