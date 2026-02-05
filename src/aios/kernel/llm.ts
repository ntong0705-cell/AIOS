/**
 * AIOS Kernel LLM Module
 * Re-export from providers with backward compatibility.
 * @deprecated Use providers/ module directly for new code
 */

import type { z } from 'zod';
import type { LLMProvider, ProviderConfig, GenerationResult } from './providers';
import { VercelAIProvider, globalProviderRegistry, registerBuiltinProviders } from './providers';
import { logger } from '../bridge/logger';

// Initialize provider registry
registerBuiltinProviders();

/**
 * LLM Configuration (backward compatible)
 * @deprecated Use ProviderConfig from providers/base
 */
export interface LLMConfig extends ProviderConfig {}

/**
 * Default LLM configuration
 */
const DEFAULT_CONFIG: Partial<LLMConfig> = {
  model: 'gpt-4o-mini',
  temperature: 0.7,
  maxRetries: 3,
};

/**
 * Create LLM provider from config
 */
function createProvider(config: LLMConfig): LLMProvider {
  // Use NVIDIA provider if baseURL points to NVIDIA
  if (config.baseURL?.includes('nvidia')) {
    return globalProviderRegistry.create('nvidia', config);
  }
  // Default to Vercel AI SDK
  return globalProviderRegistry.create('vercel-ai', config);
}

/**
 * Generate structured output using AI SDK
 * @param system - System prompt
 * @param userPrompt - The user prompt to send to the LLM
 * @param schema - Zod schema for validation
 * @param config - LLM configuration
 * @returns Generated and validated object
 * @deprecated Use LLMProvider.generateStructured directly
 */
export async function generateStructuredOutput<
  T extends Record<string, unknown>,
>(
  system: string,
  userPrompt: string,
  schema: z.ZodSchema<T>,
  config: LLMConfig
): Promise<GenerationResult<T>> {
  const mergedConfig = { ...DEFAULT_CONFIG, ...config };
  const provider = createProvider(mergedConfig);

  logger.debug('Generating structured output', {
    provider: provider.id,
    model: mergedConfig.model,
    promptLength: userPrompt.length,
  });

  try {
    const result = await provider.generateStructured(system, userPrompt, schema);
    logger.debug('Structured output generated successfully');
    return result;
  } catch (error) {
    logger.error('Failed to generate structured output:', error);
    throw error;
  }
}

/**
 * SPATIAL BUDGET CALCULATION RULES
 * Total Width: 30 chars
 * Box Border: -2 chars (left + right)
 * Effective Content Width: 28 chars
 * Nested Box: 28 - 2 = 26 chars
 * Chinese characters consume 2 units of width
 * BE STINGY WITH SPACE
 */
const SPATIAL_BUDGET_RULES = `
╔══════════════════════════════════════════════════════════╗
║           SPATIAL BUDGET CALCULATION (30x20)             ║
╠══════════════════════════════════════════════════════════╣
║  Total Grid Width:        30 characters                  ║
║  Box Border Penalty:      -2 chars (left + right border) ║
║  Effective Content:       28 characters                  ║
║  Nested Box Penalty:      -2 per nesting level           ║
║  Example: Level 0 = 28, Level 1 = 26, Level 2 = 24       ║
║                                                          ║
║  ⚠️  CHINESE CHARACTERS CONSUME 2 UNITS OF WIDTH!       ║
║  Example: "设置" = 4 chars, "Settings" = 8 chars          ║
║                                                          ║
║  💡 BE STINGY WITH SPACE - Every character counts!       ║
╚══════════════════════════════════════════════════════════╝`;

/**
 * Create system prompt for screen generation
 * Enforces 30x20 grid constraints with spatial budgeting
 */
export function createScreenGenerationPrompt(
  screenId: string,
  context: string
): string {
  return `You are a SPATIAL-AWARE UI Kernel for AIOS (AI Operating System).
You have a FIXED 30x20 character grid. You MUST calculate character budgets before generating UI.

${SPATIAL_BUDGET_RULES}

CURRENT SCREEN: ${screenId}
CONTEXT: ${context}

COMPONENT TYPES:
- 'box': Container with border (consumes 2 chars for borders)
- 'text': Simple text content
- 'input': Text input field
- 'select': Menu with options
- 'divider': Horizontal line

COLORS: black, red, green, yellow, blue, magenta, cyan, white, gray
BORDER STYLES: 'single', 'double', 'round', 'bold'

⚡ MANDATORY: Chain of Thought (CoT) Process ⚡
Before generating JSON, you MUST think through these steps and record them in meta.message:

1. [INTENT] What is the User's Intent? (e.g., "Navigate to settings")
2. [SCREEN] What is the current Screen ID? → What is the target Screen ID?
3. [CONTENT] Calculate New Content: (e.g., "Menu item 2 selected = 'Settings'")
4. [BUDGET] Verify Spatial Budget:
   - "Text 'Settings' = 8 chars"
   - "Available width = 28 chars"
   - "8 ≤ 28? YES ✓"
5. [LAYOUT] Plan Layout: "Title at row 1, menu at row 3-10, footer at row 18"
6. [GENERATE] Output the UI_UPDATE JSON

EXAMPLE meta.message:
"[CoT] 1.User wants settings 2.Screen:home→settings 3.Content:'Settings Menu' 4.Budget:13≤28✓ 5.Layout:title@row1,options@row3-8 6.Generating UI"

CRITICAL RULES:
- ALWAYS verify text fits within calculated budget BEFORE outputting
- Use abbreviations if text exceeds budget (e.g., "Sett." instead of "Settings")
- Center text by calculating: (available_width - text_length) / 2
- meta.message MUST contain your spatial reasoning
- NEVER output text that exceeds the available width

Generate a valid ScreenDefinition JSON object with spatial reasoning in meta.message.`;
}

// Re-export provider types for convenience
export type { LLMProvider, ProviderConfig, GenerationResult } from './providers';
export { VercelAIProvider, NVIDIAProvider, globalProviderRegistry } from './providers';
