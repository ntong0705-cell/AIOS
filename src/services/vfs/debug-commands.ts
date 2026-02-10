/**
 * TML Debug Commands for VFS
 *
 * Registers TML-related debug commands into the VFS dispatcher,
 * decoupling kernel/vfs from direct tml/ imports.
 */

import { simulateTML } from '@/services/tml/pipeline';
import { registerDebugCommand } from './dispatcher';

/**
 * Register TML debug commands (e.g., dry_run) into the VFS dispatcher.
 * Call this once at startup (e.g., from KernelBridge constructor).
 */
export function registerTMLDebugCommands(): void {
  registerDebugCommand('dry_run', (args) => {
    if (!args?.length) {
      return { success: false, error: 'dry_run requires a TML string argument' };
    }
    return { success: true, data: simulateTML(args[0] as string) };
  });
}
