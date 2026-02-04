import { PHYSICS_CONSTANTS } from "./constants";

export interface SystemMetrics {
  remainingEnergy: number; // 0-1
  entropyLevel: number; // 0-1
  lifeStatus: 'ACTIVE' | 'CRITICAL' | 'TERMINATING';
}

export class Metabolism {
  private currentTokens: number = 0;
  
  constructor(initialTokens: number = 0) {
    this.currentTokens = initialTokens;
  }

  public getTokens(): number { return this.currentTokens; }
  public setTokens(tokens: number): void { this.currentTokens = tokens; }

  public consume(tokens: number) {
    this.currentTokens += tokens;
  }

  public getMetrics(): SystemMetrics {
    const entropy = this.currentTokens / PHYSICS_CONSTANTS.ENTROPY.MAX_TOKENS;
    
    let status: SystemMetrics['lifeStatus'] = 'ACTIVE';
    if (entropy > PHYSICS_CONSTANTS.ENTROPY.CRITICAL_THRESHOLD) {
      status = 'TERMINATING';
    } else if (entropy > PHYSICS_CONSTANTS.ENTROPY.WARNING_THRESHOLD) {
      status = 'CRITICAL';
    }

    return {
      remainingEnergy: Math.max(0, 1 - entropy),
      entropyLevel: entropy,
      lifeStatus: status
    };
  }

  public getSystemHeader(): string {
    const metrics = this.getMetrics();
    return `[SYSTEM_METRICS]:\nRemaining_Energy: ${(metrics.remainingEnergy * 100).toFixed(1)}%\nEntropy_Level: ${(metrics.entropyLevel * 100).toFixed(1)}%\nLife_Status: ${metrics.lifeStatus}\nPhysical_Constraints: ${PHYSICS_CONSTANTS.VRAM.WIDTH}x${PHYSICS_CONSTANTS.VRAM.HEIGHT} Grid`;
  }
}