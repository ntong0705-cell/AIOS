/**
 * AIOS GlitchOverlay Component
 * Visual noise effects for heat/energy stress states.
 */

import type { ISession } from '../../protocol/core';

/**
 * Glitch overlay for heat/energy stress states.
 *
 * When system heat is high (>80) or energy is low (<20), applies
 * visual "noise" using `░ ▒ ▓` characters to indicate system stress.
 */
export class GlitchOverlay {
  private static readonly NOISE_CHARS = ['░', '▒', '▓'];
  private static readonly GLITCH_CHARS = ['█', '▀', '▄', '▌', '▐'];

  /**
   * Apply glitch effect to output based on heat and energy levels.
   */
  static apply(
    output: string,
    width: number,
    height: number,
    heat: number,
    energy: number
  ): string {
    const lines = output.split('\n');
    const intensity = Math.max(
      heat > 80 ? (heat - 80) / 20 : 0,
      energy < 20 ? (20 - energy) / 20 : 0
    );

    if (intensity <= 0) {
      return output;
    }

    // Use deterministic "random" based on line index for reproducibility
    const glitchedLines = lines.map((line, lineIndex) => {
      if (!line.trim()) return line;

      const lineHash = (lineIndex * 31) % 100;
      const shouldGlitch = lineHash < intensity * 50;

      if (!shouldGlitch) {
        return line;
      }

      const chars = line.split('');
      const numGlitches = Math.floor(intensity * 3) + 1;

      for (let i = 0; i < numGlitches; i++) {
        const pos = (lineIndex * 17 + i * 13) % chars.length;
        if (chars[pos] && chars[pos] !== ' ') {
          const noiseIndex = (lineIndex + i) % GlitchOverlay.NOISE_CHARS.length;
          chars[pos] = GlitchOverlay.NOISE_CHARS[noiseIndex];
        }
      }

      return chars.join('');
    });

    return glitchedLines.join('\n');
  }

  /**
   * Create a static noise pattern for background effects.
   */
  static createNoisePattern(width: number, height: number, density: number = 0.3): string {
    const lines: string[] = [];

    for (let y = 0; y < height; y++) {
      let line = '';
      for (let x = 0; x < width; x++) {
        const shouldNoise = ((x * 7 + y * 13) % 100) < density * 100;
        if (shouldNoise) {
          const charIndex = (x + y) % GlitchOverlay.NOISE_CHARS.length;
          line += GlitchOverlay.NOISE_CHARS[charIndex];
        } else {
          line += ' ';
        }
      }
      lines.push(line);
    }

    return lines.join('\n');
  }

  /**
   * Apply a "corrupted" effect to text, randomly replacing characters.
   */
  static corruptText(text: string, corruptionLevel: number = 0.2): string {
    const chars = text.split('');
    return chars
      .map((char, index) => {
        if (char === ' ' || char === '\n') return char;
        const shouldCorrupt = ((index * 17) % 100) < corruptionLevel * 100;
        if (shouldCorrupt) {
          const charIndex = index % GlitchOverlay.GLITCH_CHARS.length;
          return GlitchOverlay.GLITCH_CHARS[charIndex];
        }
        return char;
      })
      .join('');
  }

  /**
   * Get glitch intensity based on session metabolism.
   */
  static getGlitchIntensity(session: ISession | undefined): number {
    if (!session) return 0;
    const { energy, heat } = session.metabolism;
    return Math.max(
      heat > 80 ? (heat - 80) / 20 : 0,
      energy < 20 ? (20 - energy) / 20 : 0
    );
  }

  /**
   * Check if glitch effect should be applied based on session metabolism.
   */
  static shouldApplyGlitch(session: ISession | undefined): boolean {
    return GlitchOverlay.getGlitchIntensity(session) > 0;
  }
}
