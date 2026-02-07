/**
 * AIOS Renderer Utilities (Compatibility Re-exports)
 *
 * This file is kept for backward compatibility.
 * All functionality has been moved to subdirectories:
 * - `utils/` - Pure utility functions
 * - `components/` - Component classes (Spinner, ProgressBar, etc.)
 * - `layout/` - Layout utilities (RefIndexer)
 *
 * @deprecated Import directly from `utils/*`, `components/*`, `layout/*` submodules
 *             or from `@/aios/renderer` for the public API.
 */

// Re-export only utils for backward compatibility
// Components and layout should be imported from their respective submodules
export * from './utils/index';
