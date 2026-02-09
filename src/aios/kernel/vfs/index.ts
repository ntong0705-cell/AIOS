// Dispatcher
export {
  VFSDispatcher,
  getVFSDispatcher,
  resetVFSDispatcher,
  registerDebugCommand,
} from './dispatcher';
export type { VFSOperation, ExecCommand } from './dispatcher';

// Types
export type {
  VFSNode,
  VFSNodeType,
  VFSPermission,
  VFSRequest,
  VFSResponse,
  VFSHandler,
} from './types';

// Validators
export {
  validateStringValue,
  validateNumericValue,
  validateVDOMNode,
  validateSystemMode,
  MAX_FOCUSED_ID_LENGTH,
  MAX_STRING_LENGTH,
  MAX_HEAT_VALUE,
  MAX_ENERGY_VALUE,
} from './validators';

// Path Utilities
export {
  parseVFSPath,
  buildVFSPath,
  getParentPath,
  getBasename,
} from './path-utils';
