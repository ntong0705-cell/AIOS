/**
 * AIOS Typewriter Component
 * Progressive text reveal animation.
 */

/**
 * Typewriter animation state manager.
 *
 * Manages the progressive reveal of text character by character,
 * simulating a typewriter effect.
 */
export class Typewriter {
  private fullText: string;
  private currentIndex: number = 0;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private charDelay: number;

  constructor(text: string, charDelay: number = 50) {
    this.fullText = text;
    this.charDelay = charDelay;
  }

  /**
   * Get the currently visible text.
   */
  getCurrentText(): string {
    return this.fullText.slice(0, this.currentIndex);
  }

  /**
   * Check if the animation is complete.
   */
  isComplete(): boolean {
    return this.currentIndex >= this.fullText.length;
  }

  /**
   * Start the typewriter animation.
   */
  start(onUpdate: (text: string) => void, onComplete?: () => void): void {
    this.stop();
    this.currentIndex = 0;

    const tick = () => {
      if (this.currentIndex < this.fullText.length) {
        this.currentIndex++;
        onUpdate(this.getCurrentText());
      } else {
        this.stop();
        onComplete?.();
      }
    };

    // Initial display
    tick();

    // Continue if not complete
    if (!this.isComplete()) {
      this.intervalId = setInterval(tick, this.charDelay);
    }
  }

  /**
   * Stop the animation.
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * Reset to the beginning.
   */
  reset(): void {
    this.stop();
    this.currentIndex = 0;
  }

  /**
   * Complete the animation immediately.
   */
  complete(): void {
    this.stop();
    this.currentIndex = this.fullText.length;
  }
}
