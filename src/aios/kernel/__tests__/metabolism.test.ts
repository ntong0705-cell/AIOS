/**
 * AIOS Metabolism Monitoring Tests
 * Tests for energy consumption, heat accumulation, and INTERRUPT mode.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createSession } from '../session/factory';
import {
  consumeEnergy,
  increaseHeat,
  updateLoad,
  isEnergyDepleted,
  forceInterruptMode,
  updateMetabolism,
} from '../session/metabolism';
import { updateSystemMode } from '../session/mutations';
import type { ISession } from '../../protocol/core';

describe('Metabolism - Energy Consumption', () => {
  it('should consume energy based on token count', () => {
    const session = createSession();
    expect(session.metabolism.energy).toBe(100);

    const updated = consumeEnergy(session, 100); // 100 tokens = 10 energy
    expect(updated.metabolism.energy).toBe(90);
  });

  it('should not go below 0 energy', () => {
    const session = createSession();

    const updated = consumeEnergy(session, 2000); // 2000 tokens = 200 energy
    expect(updated.metabolism.energy).toBe(0);
  });

  it('should handle fractional energy consumption', () => {
    const session = createSession();

    const updated = consumeEnergy(session, 5); // 5 tokens = 0.5 energy
    expect(updated.metabolism.energy).toBe(99.5);
  });

  it('should not mutate original session', () => {
    const session = createSession();
    const originalEnergy = session.metabolism.energy;

    consumeEnergy(session, 100);
    expect(session.metabolism.energy).toBe(originalEnergy);
  });
});

describe('Metabolism - Heat Accumulation', () => {
  it('should increase heat by default amount', () => {
    const session = createSession();
    expect(session.metabolism.heat).toBe(0);

    const updated = increaseHeat(session);
    expect(updated.metabolism.heat).toBe(5);
  });

  it('should increase heat by custom amount', () => {
    const session = createSession();

    const updated = increaseHeat(session, 10);
    expect(updated.metabolism.heat).toBe(10);
  });

  it('should cap heat at 100', () => {
    const session = createSession({ metabolism: { energy: 100, heat: 95, load: 0 } });

    const updated = increaseHeat(session, 10);
    expect(updated.metabolism.heat).toBe(100);
  });

  it('should not mutate original session', () => {
    const session = createSession();
    const originalHeat = session.metabolism.heat;

    increaseHeat(session);
    expect(session.metabolism.heat).toBe(originalHeat);
  });
});

describe('Metabolism - Load Update', () => {
  it('should update load value', () => {
    const session = createSession();

    const updated = updateLoad(session, 50);
    expect(updated.metabolism.load).toBe(50);
  });

  it('should not mutate original session', () => {
    const session = createSession();
    const originalLoad = session.metabolism.load;

    updateLoad(session, 50);
    expect(session.metabolism.load).toBe(originalLoad);
  });
});

describe('Metabolism - Energy Depletion', () => {
  it('should return false when energy is positive', () => {
    const session = createSession({ metabolism: { energy: 50, heat: 0, load: 0 } });
    expect(isEnergyDepleted(session)).toBe(false);
  });

  it('should return true when energy is 0', () => {
    const session = createSession({ metabolism: { energy: 0, heat: 0, load: 0 } });
    expect(isEnergyDepleted(session)).toBe(true);
  });

  it('should return true when energy is negative', () => {
    // This shouldn't happen in practice, but we should handle it
    const session = createSession({ metabolism: { energy: -10, heat: 0, load: 0 } });
    expect(isEnergyDepleted(session)).toBe(true);
  });
});

describe('Metabolism - Force Interrupt Mode', () => {
  it('should switch to INTERRUPT mode', () => {
    const session = createSession();
    expect(session.mode.type).toBe('BOOT');

    const updated = forceInterruptMode(session);
    expect(updated.mode.type).toBe('INTERRUPT');
  });

  it('should include default interrupt message', () => {
    const session = createSession();

    const updated = forceInterruptMode(session);
    expect(updated.mode).toMatchObject({
      type: 'INTERRUPT',
      priority: 1,
      message: 'Energy depleted. System interrupted.',
      origin: 'metabolism',
    });
  });

  it('should accept custom interrupt parameters', () => {
    const session = createSession();

    const updated = forceInterruptMode(session, 2, 'Custom message', 'custom_origin');
    expect(updated.mode).toMatchObject({
      type: 'INTERRUPT',
      priority: 2,
      message: 'Custom message',
      origin: 'custom_origin',
    });
  });

  it('should not mutate original session', () => {
    const session = createSession();
    const originalMode = session.mode;

    forceInterruptMode(session);
    expect(session.mode).toBe(originalMode);
  });
});

describe('Metabolism - Update Metabolism', () => {
  it('should update multiple metabolism values', () => {
    const session = createSession();

    const updated = updateMetabolism(session, { energy: 50, heat: 25, load: 10 });
    expect(updated.metabolism.energy).toBe(50);
    expect(updated.metabolism.heat).toBe(25);
    expect(updated.metabolism.load).toBe(10);
  });

  it('should partially update metabolism values', () => {
    const session = createSession({ metabolism: { energy: 100, heat: 20, load: 5 } });

    const updated = updateMetabolism(session, { energy: 80 });
    expect(updated.metabolism.energy).toBe(80);
    expect(updated.metabolism.heat).toBe(20); // Unchanged
    expect(updated.metabolism.load).toBe(5); // Unchanged
  });

  it('should update lastActivity in context', () => {
    const session = createSession();
    const before = Date.now();

    const updated = updateMetabolism(session, { energy: 50 });
    const after = Date.now();

    expect(updated.context.lastActivity).toBeGreaterThanOrEqual(before);
    expect(updated.context.lastActivity).toBeLessThanOrEqual(after);
  });
});

describe('Metabolism - Integration Scenarios', () => {
  it('should handle complete turn with token consumption', () => {
    let session = createSession();

    // Simulate a turn with 500 tokens consumed
    session = consumeEnergy(session, 500); // -50 energy
    session = increaseHeat(session); // +5 heat

    expect(session.metabolism.energy).toBe(50);
    expect(session.metabolism.heat).toBe(5);
  });

  it('should force INTERRUPT when energy depleted', () => {
    let session = createSession();

    // Simulate high token consumption
    session = consumeEnergy(session, 1500); // -150 energy (capped at 0)

    if (isEnergyDepleted(session)) {
      session = forceInterruptMode(session);
    }

    expect(session.mode.type).toBe('INTERRUPT');
    expect(session.metabolism.energy).toBe(0);
  });

  it('should maintain mode if energy is not depleted', () => {
    let session = createSession({ mode: { type: 'ROOT', view: 'dashboard' } });

    session = consumeEnergy(session, 100); // -10 energy
    session = increaseHeat(session); // +5 heat

    expect(session.mode.type).toBe('ROOT');
    expect(session.metabolism.energy).toBe(90);
  });

  it('should track multiple turns correctly', () => {
    let session = createSession();

    // Turn 1: 200 tokens
    session = consumeEnergy(session, 200);
    session = increaseHeat(session);

    // Turn 2: 300 tokens
    session = consumeEnergy(session, 300);
    session = increaseHeat(session);

    // Turn 3: 100 tokens
    session = consumeEnergy(session, 100);
    session = increaseHeat(session);

    expect(session.metabolism.energy).toBe(40); // 100 - 20 - 30 - 10
    expect(session.metabolism.heat).toBe(15); // 0 + 5 + 5 + 5
  });
});

describe('Metabolism - Edge Cases', () => {
  it('should handle zero tokens', () => {
    const session = createSession();
    const updated = consumeEnergy(session, 0);
    expect(updated.metabolism.energy).toBe(100);
  });

  it('should handle zero heat increase', () => {
    const session = createSession();
    const updated = increaseHeat(session, 0);
    expect(updated.metabolism.heat).toBe(0);
  });

  it('should handle very large token counts', () => {
    const session = createSession();
    const updated = consumeEnergy(session, 10000);
    expect(updated.metabolism.energy).toBe(0);
  });

  it('should handle very large heat values', () => {
    const session = createSession();
    const updated = increaseHeat(session, 1000);
    expect(updated.metabolism.heat).toBe(100);
  });

  it('should preserve other session properties when updating metabolism', () => {
    const session = createSession({
      mode: { type: 'APP', appId: 'test-app', appState: { foo: 'bar' } },
      context: { customKey: 'customValue' },
    });

    const updated = consumeEnergy(session, 100);

    expect(updated.mode).toEqual(session.mode);
    expect(updated.context.customKey).toBe('customValue');
    expect(updated.id).toBe(session.id);
  });
});
