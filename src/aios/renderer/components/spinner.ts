/**
 * AIOS Spinner Component
 * Animated spinner for indicating ongoing processes.
 */

/**
 * Spinner state for rotating animation.
 * Uses the classic `/ - \\ |` sequence.
 */
export class Spinner {
  private static frames = ['/', '-', '\\', '|'];
  private currentFrame: number = 0;
  private intervalId: ReturnType<typeof setInterval> | null = null;

  /**
   * Get the current spinner character.
   */
  getChar(): string {
    return Spinner.frames[this.currentFrame];
  }

  /**
   * Advance to the next frame.
   */
  next(): string {
    this.currentFrame = (this.currentFrame + 1) % Spinner.frames.length;
    return this.getChar();
  }

  /**
   * Start automatic spinning.
   */
  start(intervalMs: number = 100, onFrame?: (char: string) => void): void {
    this.stop();
    this.intervalId = setInterval(() => {
      const char = this.next();
      onFrame?.(char);
    }, intervalMs);
  }

  /**
   * Stop automatic spinning.
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * Reset to the first frame.
   */
  reset(): void {
    this.currentFrame = 0;
  }

  /**
   * Get all frames for external animation control.
   */
  static getFrames(): string[] {
    return [...Spinner.frames];
  }
}
