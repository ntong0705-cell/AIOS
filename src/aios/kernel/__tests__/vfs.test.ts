/**
 * AIOS Virtual File System (VFS) Tests
 * Tests for VFS dispatcher and path handlers.
 */

import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  VFSDispatcher,
  getVFSDispatcher,
  resetVFSDispatcher,
} from '../vfs/dispatcher';
import {
  parseVFSPath,
  buildVFSPath,
  getParentPath,
  getBasename,
} from '../vfs/path-utils';
import type { VFSRequest } from '../vfs/types';
import { createSession } from '../session/factory';
import type { ISession } from '../../protocol/core';

describe('VFSDispatcher', () => {
  let dispatcher: VFSDispatcher;
  let session: ISession;

  beforeEach(() => {
    dispatcher = new VFSDispatcher();
    session = createSession();
  });

  afterEach(() => {
    resetVFSDispatcher();
  });

  describe('Path Registration', () => {
    it('should register a custom handler', async () => {
      const customHandler = vi.fn().mockReturnValue({ success: true, data: 'test' });
      dispatcher.register('/custom/path', customHandler);

      const result = await dispatcher.read('/custom/path', session);
      expect(result.success).toBe(true);
      expect(result.data).toBe('test');
    });

    it('should unregister a handler', async () => {
      const customHandler = vi.fn().mockReturnValue({ success: true, data: 'test' });
      dispatcher.register('/custom/path', customHandler);
      dispatcher.unregister('/custom/path');

      const result = await dispatcher.read('/custom/path', session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('ENOENT');
    });

    it('should list all registered paths', () => {
      const paths = dispatcher.listPaths();
      expect(paths).toContain('/sys/energy');
      expect(paths).toContain('/sys/heat');
      expect(paths).toContain('/sys/load');
      expect(paths).toContain('/dev/ui/root');
      expect(paths).toContain('/dev/ui/focused');
      expect(paths).toContain('/proc/mode');
      expect(paths).toContain('/proc/session');
    });
  });

  describe('/sys/energy', () => {
    it('should read energy value', async () => {
      const result = await dispatcher.read('/sys/energy', session);
      expect(result.success).toBe(true);
      expect(result.data).toBe(100); // Default energy
    });

    it('should write energy value', async () => {
      const result = await dispatcher.write('/sys/energy', 50, session);
      expect(result.success).toBe(true);
      expect(result.data).toBe(50);
    });

    it('should reject invalid energy values', async () => {
      const result = await dispatcher.write('/sys/energy', 150, session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid energy');
    });

    it('should reject negative energy values', async () => {
      const result = await dispatcher.write('/sys/energy', -10, session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid energy');
    });

    it('should reject non-numeric energy values', async () => {
      const result = await dispatcher.write('/sys/energy', 'invalid', session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid energy');
    });

    describe('Input Validation', () => {
      it('should reject extremely large energy values', async () => {
        const result = await dispatcher.write('/sys/energy', 999999, session);
        expect(result.success).toBe(false);
        expect(result.error).toContain('Invalid energy');
      });

      it('should reject null energy values', async () => {
        const result = await dispatcher.write('/sys/energy', null, session);
        expect(result.success).toBe(false);
        expect(result.error).toContain('Invalid energy');
      });

      it('should reject undefined energy values', async () => {
        const result = await dispatcher.write('/sys/energy', undefined, session);
        expect(result.success).toBe(false);
        expect(result.error).toContain('Invalid energy');
      });
    });
  });

  describe('/sys/heat', () => {
    it('should read heat value', async () => {
      const result = await dispatcher.read('/sys/heat', session);
      expect(result.success).toBe(true);
      expect(result.data).toBe(0); // Default heat
    });

    it('should write heat value', async () => {
      const result = await dispatcher.write('/sys/heat', 50, session);
      expect(result.success).toBe(true);
      expect(result.data).toBe(50);
    });

    it('should cap heat at 100', async () => {
      const result = await dispatcher.write('/sys/heat', 150, session);
      expect(result.success).toBe(true);
      expect(result.data).toBe(100);
    });

    it('should reject negative heat values', async () => {
      const result = await dispatcher.write('/sys/heat', -10, session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid heat');
    });

    describe('Input Validation', () => {
      it('should reject extremely large heat values', async () => {
        const result = await dispatcher.write('/sys/heat', 999999, session);
        expect(result.success).toBe(false);
        expect(result.error).toContain('Invalid heat');
      });

      it('should reject non-numeric heat values', async () => {
        const result = await dispatcher.write('/sys/heat', 'hot', session);
        expect(result.success).toBe(false);
        expect(result.error).toContain('Invalid heat');
      });
    });
  });

  describe('/sys/load', () => {
    it('should read load value', async () => {
      const result = await dispatcher.read('/sys/load', session);
      expect(result.success).toBe(true);
      expect(result.data).toBe(0); // Default load
    });

    it('should reject write operations', async () => {
      const result = await dispatcher.write('/sys/load', 50, session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('permission denied');
    });
  });

  describe('/dev/ui/root', () => {
    it('should read UI root', async () => {
      const result = await dispatcher.read('/dev/ui/root', session);
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data.type).toBe('box');
    });

    it('should write UI root', async () => {
      const newRoot = {
        type: 'text',
        props: { content: 'Test' },
      };
      const result = await dispatcher.write('/dev/ui/root', newRoot, session);
      expect(result.success).toBe(true);
      expect(result.data).toEqual(newRoot);
    });

    it('should reject invalid VDOM', async () => {
      const result = await dispatcher.write('/dev/ui/root', 'invalid', session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('VDOM root must be an object');
    });

    describe('Input Validation', () => {
      it('should reject null VDOM', async () => {
        const result = await dispatcher.write('/dev/ui/root', null, session);
        expect(result.success).toBe(false);
        expect(result.error).toContain('VDOM root must be an object');
      });

      it('should reject VDOM with invalid type', async () => {
        const result = await dispatcher.write('/dev/ui/root', { type: 'invalid', props: {} }, session);
        expect(result.success).toBe(false);
      });

      it('should reject VDOM missing required props', async () => {
        const result = await dispatcher.write('/dev/ui/root', { type: 'text' }, session);
        expect(result.success).toBe(false);
      });
    });
  });

  describe('/dev/ui/focused', () => {
    it('should read focused element', async () => {
      const result = await dispatcher.read('/dev/ui/focused', session);
      expect(result.success).toBe(true);
      expect(result.data).toBe('welcome-screen'); // Default focused
    });

    it('should write focused element', async () => {
      const result = await dispatcher.write('/dev/ui/focused', 'new-element', session);
      expect(result.success).toBe(true);
      expect(result.data).toBe('new-element');
    });

    describe('Input Validation', () => {
      it('should reject overly long focused IDs', async () => {
        const longId = 'a'.repeat(300);
        const result = await dispatcher.write('/dev/ui/focused', longId, session);
        expect(result.success).toBe(false);
        expect(result.error).toContain('exceeds maximum length');
      });

      it('should handle null focused ID', async () => {
        const result = await dispatcher.write('/dev/ui/focused', null, session);
        expect(result.success).toBe(true);
        expect(result.data).toBe('');
      });

      it('should reject focused IDs with control characters', async () => {
        const result = await dispatcher.write('/dev/ui/focused', 'test\x00id', session);
        expect(result.success).toBe(false);
        expect(result.error).toContain('invalid characters');
      });
    });
  });

  describe('/proc/mode', () => {
    it('should read current mode', async () => {
      const result = await dispatcher.read('/proc/mode', session);
      expect(result.success).toBe(true);
      expect(result.data).toEqual({ type: 'BOOT' });
    });

    it('should write new mode', async () => {
      const newMode = { type: 'ROOT', view: 'dashboard' };
      const result = await dispatcher.write('/proc/mode', newMode, session);
      expect(result.success).toBe(true);
      expect(result.data).toEqual(newMode);
    });

    it('should reject invalid mode', async () => {
      const result = await dispatcher.write('/proc/mode', { invalid: true }, session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('System mode must have a "type" property');
    });

    it('should reject invalid mode type', async () => {
      const result = await dispatcher.write('/proc/mode', { type: 'INVALID' }, session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid mode type');
    });

    it('should exec mode switch command', async () => {
      const result = await dispatcher.exec('/proc/mode', 'switch', ['ROOT'], session);
      expect(result.success).toBe(true);
      expect(result.data).toEqual({ type: 'ROOT' });
    });

    it('should reject unknown exec command', async () => {
      const result = await dispatcher.exec('/proc/mode', 'unknown', [], session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Unknown command');
    });

    it('should reject mode switch without args', async () => {
      const result = await dispatcher.exec('/proc/mode', 'switch', [], session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('requires a valid mode argument');
    });

    describe('Input Validation', () => {
      it('should reject non-string mode in exec', async () => {
        const result = await dispatcher.exec('/proc/mode', 'switch', [123], session);
        expect(result.success).toBe(false);
        expect(result.error).toContain('requires a valid mode argument');
      });

      it('should reject null mode in write', async () => {
        const result = await dispatcher.write('/proc/mode', null, session);
        expect(result.success).toBe(false);
        expect(result.error).toContain('System mode must be an object');
      });

      it('should normalize mode to uppercase in exec', async () => {
        const result = await dispatcher.exec('/proc/mode', 'switch', ['root'], session);
        expect(result.success).toBe(true);
        expect(result.data).toEqual({ type: 'ROOT' });
      });
    });
  });

  describe('/proc/session', () => {
    it('should read session metadata', async () => {
      const result = await dispatcher.read('/proc/session', session);
      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('id');
      expect(result.data).toHaveProperty('turnCount');
      expect(result.data).toHaveProperty('context');
    });

    it('should reject write operations', async () => {
      const result = await dispatcher.write('/proc/session', {}, session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('permission denied');
    });
  });

  describe('Directory Listings', () => {
    it('should list /sys directory', async () => {
      const result = await dispatcher.read('/sys', session);
      expect(result.success).toBe(true);
      expect(result.data).toContain('energy');
      expect(result.data).toContain('heat');
      expect(result.data).toContain('load');
    });

    it('should list /dev/ui directory', async () => {
      const result = await dispatcher.read('/dev/ui', session);
      expect(result.success).toBe(true);
      expect(result.data).toContain('root');
      expect(result.data).toContain('focused');
    });

    it('should list /proc directory', async () => {
      const result = await dispatcher.read('/proc', session);
      expect(result.success).toBe(true);
      expect(result.data).toContain('mode');
      expect(result.data).toContain('session');
    });
  });

  describe('Error Handling', () => {
    it('should return ENOENT for non-existent path', async () => {
      const result = await dispatcher.read('/non/existent', session);
      expect(result.success).toBe(false);
      expect(result.error).toContain('ENOENT');
    });

    it('should include metadata in responses', async () => {
      const result = await dispatcher.read('/sys/energy', session);
      expect(result.metadata).toBeDefined();
      expect(result.metadata?.path).toBe('/sys/energy');
      expect(result.metadata?.operation).toBe('read');
      expect(result.metadata?.timestamp).toBeGreaterThan(0);
    });
  });
});

describe('Path Utilities', () => {
  describe('parseVFSPath', () => {
    it('should parse simple path', () => {
      const result = parseVFSPath('/sys/energy');
      expect(result).toEqual(['sys', 'energy']);
    });

    it('should parse nested path', () => {
      const result = parseVFSPath('/a/b/c/d');
      expect(result).toEqual(['a', 'b', 'c', 'd']);
    });

    it('should handle root path', () => {
      const result = parseVFSPath('/');
      expect(result).toEqual([]);
    });

    it('should handle trailing slash', () => {
      const result = parseVFSPath('/sys/energy/');
      expect(result).toEqual(['sys', 'energy']);
    });
  });

  describe('buildVFSPath', () => {
    it('should build simple path', () => {
      const result = buildVFSPath(['sys', 'energy']);
      expect(result).toBe('/sys/energy');
    });

    it('should handle empty array', () => {
      const result = buildVFSPath([]);
      expect(result).toBe('/');
    });

    it('should handle single component', () => {
      const result = buildVFSPath(['sys']);
      expect(result).toBe('/sys');
    });
  });

  describe('getParentPath', () => {
    it('should get parent of nested path', () => {
      const result = getParentPath('/sys/energy');
      expect(result).toBe('/sys');
    });

    it('should return null for root-level path', () => {
      const result = getParentPath('/sys');
      expect(result).toBeNull();
    });

    it('should return null for root', () => {
      const result = getParentPath('/');
      expect(result).toBeNull();
    });
  });

  describe('getBasename', () => {
    it('should get basename of nested path', () => {
      const result = getBasename('/sys/energy');
      expect(result).toBe('energy');
    });

    it('should get basename of simple path', () => {
      const result = getBasename('/sys');
      expect(result).toBe('sys');
    });

    it('should handle root', () => {
      const result = getBasename('/');
      expect(result).toBe('');
    });
  });
});

describe('Global VFS Dispatcher', () => {
  afterEach(() => {
    resetVFSDispatcher();
  });

  it('should return singleton instance', () => {
    const dispatcher1 = getVFSDispatcher();
    const dispatcher2 = getVFSDispatcher();
    expect(dispatcher1).toBe(dispatcher2);
  });

  it('should create new instance after reset', () => {
    const dispatcher1 = getVFSDispatcher();
    resetVFSDispatcher();
    const dispatcher2 = getVFSDispatcher();
    expect(dispatcher1).not.toBe(dispatcher2);
  });
});
