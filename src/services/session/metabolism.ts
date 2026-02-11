/**
 * AIOS Session Metabolism
 *
 * Metabolism state management functions.
 */

import type { ISession } from '@/schemas/core';
import { getDiagnostics } from '@/services/kernel/diagnostics';
import { METABOLISM } from '@/schemas/constants';

// ==========================================
// Metabolism Management
// ==========================================

/**
 * Updates the metabolism state of a session.
 */
export function updateMetabolism(
  session: ISession,
  updates: Partial<ISession['metabolism']>
): ISession {
  const previousHeat = session.metabolism.heat;
  const newHeat = updates.heat ?? previousHeat;
  const heatDelta = newHeat - previousHeat;

  // Detect metabolic spike (>15 heat increase in one tick)
  if (heatDelta > 15) {
    getDiagnostics().logEvent(
      'METABOLIC_SPIKE',
      `Heat increased by ${heatDelta.toFixed(1)} in one tick`,
      'WARN',
      { heatDelta, previousHeat, currentHeat: newHeat }
    );
  }

  return {
    ...session,
    metabolism: {
      ...session.metabolism,
      ...updates,
    },
    context: {
      ...session.context,
      lastActivity: Date.now(),
    },
  };
}

/**
 * Consumes energy based on token usage.
 * Each token consumes 0.1 energy.
 */
export function consumeEnergy(session: ISession, tokens: number): ISession {
  const energyConsumed = tokens * 0.1;
  const newEnergy = Math.max(0, session.metabolism.energy - energyConsumed);

  return updateMetabolism(session, { energy: newEnergy });
}

/**
 * Increases heat based on reasoning density.
 * Each turn adds 5 heat, capped at 100.
 * No heat accumulation during IDLE state.
 */
export function increaseHeat(session: ISession, amount: number = 5): ISession {
  // Skip heat increase if session is in IDLE state
  if (isIdleState(session)) {
    return session;
  }
  const newHeat = Math.min(100, session.metabolism.heat + amount);
  return updateMetabolism(session, { heat: newHeat });
}

/**
 * Checks if the session is in IDLE state (no pending activity).
 * IDLE state prevents heat accumulation.
 */
export function isIdleState(session: ISession): boolean {
  const lastActivity = session.context?.lastActivity;
  if (!lastActivity) return false;

  // Consider idle if no activity in the last 30 seconds
  const IDLE_THRESHOLD_MS = 30000;
  return Date.now() - lastActivity > IDLE_THRESHOLD_MS;
}

/**
 * Applies Base Metabolic Rate (BMR) - deducts energy per interaction round.
 * This eliminates "play dead" rewards by ensuring energy decreases each turn.
 */
export function applyBaseMetabolicRate(session: ISession): ISession {
  const bmrDeduction = METABOLISM.BASE_METABOLIC_RATE;
  const newEnergy = Math.max(0, session.metabolism.energy - bmrDeduction);

  // Log if energy drops below critical threshold
  if (newEnergy < 10 && session.metabolism.energy >= 10) {
    getDiagnostics().logEvent(
      'METABOLIC_WARNING',
      `Energy critically low: ${newEnergy.toFixed(1)}`,
      'WARN',
      { energy: newEnergy, bmrDeduction }
    );
  }

  return updateMetabolism(session, { energy: newEnergy });
}

/**
 * Updates the cognitive load based on context complexity.
 */
export function updateLoad(session: ISession, load: number): ISession {
  return updateMetabolism(session, { load });
}

/**
 * Checks if the session has run out of energy.
 */
export function isEnergyDepleted(session: ISession): boolean {
  return session.metabolism.energy <= 0;
}

/**
 * Forces the session into INTERRUPT mode when energy is depleted.
 */
export function forceInterruptMode(
  session: ISession,
  priority: number = 1,
  message: string = 'Energy depleted. System interrupted.',
  origin: string = 'metabolism'
): ISession {
  return {
    ...session,
    mode: {
      type: 'INTERRUPT',
      priority,
      message,
      origin,
    },
    context: {
      ...session.context,
      lastActivity: Date.now(),
    },
  };
}
