// Factory
export {
  createSession,
  incrementTurn,
  generateSessionId,
  isValidSessionId,
  SESSION_ID_PATTERN,
  createDefaultUIState,
  createDefaultMetabolism,
  createDefaultSystemMode,
} from './factory';

// Manager
export { SessionManager } from './manager';

// Metabolism
export {
  updateMetabolism,
  consumeEnergy,
  increaseHeat,
  updateLoad,
  isEnergyDepleted,
  forceInterruptMode,
} from './metabolism';

// Mutations
export {
  updateSessionUI,
  addMessageToHistory,
  createUserMessage,
  createAssistantMessage,
  createToolMessage,
  updateSessionContext,
  updateSystemMode,
} from './mutations';

// Formatters
export {
  formatHistoryForPrompt,
} from './formatters';

// Visual Heat
export {
  calculatePixelDensity,
  calculateVisualHeat,
} from './visual-heat';
export type { HeatConfig } from './visual-heat';
