/**
 * Mock stdout for capturing Ink output
 *
 * Captures all written data without actually writing to terminal.
 * Extends EventEmitter to satisfy Ink's requirements for stdout.
 */

import { EventEmitter } from 'events';

/**
 * Mock stdout that captures all written data.
 * Used to extract the ANSI output from Ink without actually writing to terminal.
 *
 * Extends EventEmitter to satisfy Ink's requirements for stdout.
 * Implements isTTY to enable ANSI color output from Ink/chalk.
 */
export class MockStdout extends EventEmitter {
  private buffer: string[] = [];
  public columns: number;
  public rows: number;
  public isTTY: boolean = true;

  constructor(columns: number, rows: number) {
    super();
    this.columns = columns;
    this.rows = rows;
  }

  write(chunk: string | Buffer): boolean {
    this.buffer.push(typeof chunk === 'string' ? chunk : chunk.toString());
    return true;
  }

  getOutput(): string {
    // Join all output and strip ANSI cursor movement sequences
    // Ink adds cursor positioning that we don't need for snapshots
    return this.buffer.join('');
  }

  clear(): void {
    this.buffer = [];
  }
}
