/**
 * Daemon Manager
 *
 * Utilities for detecting daemon liveness via heartbeat file and
 * auto-spawning the daemon when it's not running.
 *
 * The heartbeat file (aios_bus/.daemon.heartbeat) is written by the daemon
 * every loop iteration (~1s). If the file is missing or stale (>15s old),
 * the daemon is considered dead.
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawn } from 'child_process';

/** Maximum age (ms) of heartbeat before daemon is considered dead */
const HEARTBEAT_MAX_AGE_MS = 15_000;

/** Polling interval (ms) when waiting for daemon to start */
const SPAWN_POLL_INTERVAL_MS = 500;

/** Maximum time (ms) to wait for daemon to start */
const SPAWN_TIMEOUT_MS = 10_000;

export interface HeartbeatData {
    pid: number;
    timestamp: number;
    directChannelPort?: number;
}

/**
 * In-process lock to prevent concurrent spawn attempts.
 * If a spawn is already in progress, subsequent callers share the same promise.
 */
let pendingSpawn: Promise<void> | null = null;

/**
 * Get the path to the heartbeat file for a given bus root.
 */
function heartbeatPath(busRoot: string): string {
    return path.join(busRoot, '.daemon.heartbeat');
}

/**
 * Read and validate the heartbeat file.
 *
 * Returns the parsed HeartbeatData if the file exists and its timestamp
 * is less than HEARTBEAT_MAX_AGE_MS old. Returns null otherwise.
 */
export function readHeartbeat(busRoot: string): HeartbeatData | null {
    const hbPath = heartbeatPath(busRoot);

    try {
        if (!fs.existsSync(hbPath)) {
            return null;
        }

        const content = fs.readFileSync(hbPath, 'utf-8');
        const data: HeartbeatData = JSON.parse(content);
        const age = Date.now() - data.timestamp;

        if (age >= 0 && age < HEARTBEAT_MAX_AGE_MS) {
            return data;
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Check whether the daemon is alive by reading the heartbeat file.
 *
 * Returns true if the heartbeat file exists and its timestamp is
 * less than HEARTBEAT_MAX_AGE_MS old.
 */
export function isDaemonAlive(busRoot: string): boolean {
    return readHeartbeat(busRoot) !== null;
}

/**
 * Spawn the daemon and poll until heartbeat appears.
 * This is the internal implementation — callers should use ensureDaemon().
 */
async function spawnAndWait(busRoot: string): Promise<void> {
    // Resolve path to daemon script relative to this module
    const daemonScript = path.resolve(__dirname, '../../../scripts/aios-enhanced-daemon.ts');
    const projectRoot = path.resolve(__dirname, '../../..');

    const isWindows = process.platform === 'win32';
    const child = spawn(
        'npx',
        ['tsx', daemonScript, `--bus-root=${busRoot}`],
        {
            detached: true,
            stdio: 'ignore',
            cwd: projectRoot,
            shell: isWindows,
        }
    );

    // Prevent unhandled 'error' event from crashing the parent process.
    // The poll loop below will timeout and throw a clear error instead.
    child.on('error', () => {});

    // Allow the parent process to exit independently of the child
    child.unref();

    // Poll for heartbeat to appear
    const deadline = Date.now() + SPAWN_TIMEOUT_MS;

    while (Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, SPAWN_POLL_INTERVAL_MS));

        if (isDaemonAlive(busRoot)) {
            return;
        }
    }

    throw new Error(
        `Failed to start daemon: heartbeat not detected within ${SPAWN_TIMEOUT_MS / 1000}s. ` +
        `Check that ${daemonScript} exists and can run.`
    );
}

/**
 * Ensure the daemon is running. If the heartbeat indicates the daemon
 * is dead or missing, spawn a new daemon process and wait for it to
 * become alive (heartbeat file appears with a fresh timestamp).
 *
 * Concurrent calls within the same process are coalesced — only one
 * spawn attempt runs at a time.
 *
 * @throws Error if the daemon fails to start within SPAWN_TIMEOUT_MS
 */
export async function ensureDaemon(busRoot: string): Promise<void> {
    if (isDaemonAlive(busRoot)) {
        return;
    }

    // If a spawn is already in progress, wait for it instead of spawning again
    if (pendingSpawn) {
        return pendingSpawn;
    }

    pendingSpawn = spawnAndWait(busRoot).finally(() => {
        pendingSpawn = null;
    });

    return pendingSpawn;
}
