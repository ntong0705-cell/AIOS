/**
 * Kernel Diagnostics Tests
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { KernelDiagnostics, getDiagnostics, logSystemEvent } from '../diagnostics';

describe('KernelDiagnostics', () => {
  beforeEach(() => {
    KernelDiagnostics.reset();
  });

  describe('Event Logging', () => {
    it('should log events to circular buffer', () => {
      const diag = KernelDiagnostics.getInstance();
      const event = diag.logEvent('TML_CLIP', 'Test clip', 'WARN', { x: 5, y: 10 });

      expect(event.type).toBe('TML_CLIP');
      expect(event.message).toBe('Test clip');
      expect(event.metadata).toEqual({ x: 5, y: 10 });
    });

    it('should maintain circular buffer of size 50', () => {
      const diag = KernelDiagnostics.getInstance(5); // Small buffer for testing

      for (let i = 0; i < 10; i++) {
        diag.logEvent('TML_CLIP', `Event ${i}`);
      }

      const events = diag.getAllEvents();
      expect(events.length).toBe(5); // Only last 5 kept
      expect(events[0].message).toBe('Event 5'); // Oldest remaining
      expect(events[4].message).toBe('Event 9'); // Newest
    });

    it('should return recent events in correct order', () => {
      const diag = KernelDiagnostics.getInstance();

      diag.logEvent('TML_CLIP', 'First');
      diag.logEvent('TML_PARSE_ERR', 'Second');
      diag.logEvent('VFS_DENIED', 'Third');

      const recent = diag.getRecentEvents(2);
      expect(recent.length).toBe(2);
      expect(recent[0].message).toBe('Third'); // Newest first
      expect(recent[1].message).toBe('Second');
    });
  });

  describe('Telemetry', () => {
    it('should track tag and ascii counts', () => {
      const diag = KernelDiagnostics.getInstance();

      diag.recordTagCount(10);
      diag.recordAsciiCount(90);

      const telemetry = diag.getTelemetry();
      expect(telemetry.executionEntropy.tagCount).toBe(10);
      expect(telemetry.executionEntropy.asciiCount).toBe(90);
      expect(telemetry.executionEntropy.ratio).toBe(0.1);
    });

    it('should increment tag count', () => {
      const diag = KernelDiagnostics.getInstance();

      diag.incrementTagCount();
      diag.incrementTagCount();

      expect(diag.getTelemetry().executionEntropy.tagCount).toBe(2);
    });

    it('should add ascii count', () => {
      const diag = KernelDiagnostics.getInstance();

      diag.addAsciiCount(50);
      diag.addAsciiCount(25);

      expect(diag.getTelemetry().executionEntropy.asciiCount).toBe(75);
    });

    it('should maintain pixel density history', () => {
      const diag = KernelDiagnostics.getInstance();

      diag.recordPixelDensity(0.5);
      diag.recordPixelDensity(0.6);
      diag.recordPixelDensity(0.7);

      const telemetry = diag.getTelemetry();
      expect(telemetry.pixelDensityHistory).toEqual([0.5, 0.6, 0.7]);
    });

    it('should cap pixel density history at 10 entries', () => {
      const diag = KernelDiagnostics.getInstance();

      for (let i = 0; i < 15; i++) {
        diag.recordPixelDensity(i / 100);
      }

      const telemetry = diag.getTelemetry();
      expect(telemetry.pixelDensityHistory.length).toBe(10);
    });

    it('should track latency', () => {
      const diag = KernelDiagnostics.getInstance();

      diag.markTokenIn();
      // Simulate some work
      const latency = diag.markAnsiOut();

      expect(latency).toBeGreaterThanOrEqual(0);
      const telemetry = diag.getTelemetry();
      expect(telemetry.latencyTrace).not.toBeNull();
      expect(telemetry.latencyTrace?.latencyMs).toBe(latency);
    });
  });

  describe('Formatted Output', () => {
    it('should format logs correctly', () => {
      const diag = KernelDiagnostics.getInstance();
      diag.logEvent('TML_CLIP', 'Test message', 'WARN');

      const formatted = diag.getFormattedLogs();
      expect(formatted).toContain('[SYSTEM LOG]');
      expect(formatted).toContain('WARN:');
      expect(formatted).toContain('TML_CLIP');
      expect(formatted).toContain('Test message');
      expect(formatted).toContain('[/SYSTEM LOG]');
    });

    it('should format telemetry correctly', () => {
      const diag = KernelDiagnostics.getInstance();
      diag.recordTagCount(5);
      diag.recordAsciiCount(95);
      diag.recordPixelDensity(0.5);

      const formatted = diag.getFormattedTelemetry();
      expect(formatted).toContain('[TELEMETRY]');
      expect(formatted).toContain('Tags: 5');
      expect(formatted).toContain('ASCII: 95');
      expect(formatted).toContain('Ratio:');
      expect(formatted).toContain('[/TELEMETRY]');
    });

    it('should return empty log message when no events', () => {
      const diag = KernelDiagnostics.getInstance();
      const formatted = diag.getFormattedLogs();
      expect(formatted).toContain('No events recorded');
    });
  });

  describe('Log Snapshot', () => {
    it('should return log snapshot with event counts', () => {
      const diag = KernelDiagnostics.getInstance();

      diag.logEvent('TML_CLIP', 'Clip 1');
      diag.logEvent('TML_CLIP', 'Clip 2');
      diag.logEvent('TML_PARSE_ERR', 'Parse error');

      const snapshot = diag.getLogSnapshot(5);
      expect(snapshot.events.length).toBe(3);
      expect(snapshot.totalEvents).toBe(3);
      expect(snapshot.eventCounts.TML_CLIP).toBe(2);
      expect(snapshot.eventCounts.TML_PARSE_ERR).toBe(1);
      expect(snapshot.eventCounts.VFS_DENIED).toBe(0);
    });
  });

  describe('Singleton Pattern', () => {
    it('should return same instance', () => {
      const d1 = KernelDiagnostics.getInstance();
      const d2 = KernelDiagnostics.getInstance();
      expect(d1).toBe(d2);
    });

    it('should create new instance after reset', () => {
      const d1 = KernelDiagnostics.getInstance();
      KernelDiagnostics.reset();
      const d2 = KernelDiagnostics.getInstance();
      expect(d1).not.toBe(d2);
    });
  });

  describe('Convenience Exports', () => {
    it('should log event via logSystemEvent helper', () => {
      KernelDiagnostics.reset();
      const event = logSystemEvent('VFS_DENIED', 'Access denied', 'ERROR', { path: '/test' });

      expect(event.type).toBe('VFS_DENIED');
      expect(event.severity).toBe('ERROR');
    });

    it('should get same instance via getDiagnostics helper', () => {
      const d1 = getDiagnostics();
      const d2 = KernelDiagnostics.getInstance();
      expect(d1).toBe(d2);
    });
  });

  describe('Clear and Reset', () => {
    it('should clear all data', () => {
      const diag = KernelDiagnostics.getInstance();

      diag.logEvent('TML_CLIP', 'Test');
      diag.recordTagCount(10);
      diag.recordPixelDensity(0.5);

      diag.clear();

      expect(diag.getAllEvents().length).toBe(0);
      expect(diag.getTelemetry().executionEntropy.tagCount).toBe(0);
      expect(diag.getTelemetry().pixelDensityHistory.length).toBe(0);
    });

    it('should reset telemetry counters', () => {
      const diag = KernelDiagnostics.getInstance();

      diag.recordTagCount(10);
      diag.recordAsciiCount(100);
      diag.markTokenIn();

      diag.resetTelemetry();

      const telemetry = diag.getTelemetry();
      expect(telemetry.executionEntropy.tagCount).toBe(0);
      expect(telemetry.executionEntropy.asciiCount).toBe(0);
      expect(telemetry.latencyTrace).toBeNull();
    });
  });
});
