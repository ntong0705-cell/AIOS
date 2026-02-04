import { VRAM } from "./vram";
import { Metabolism, SystemMetrics } from "./metabolism";
import { PHYSICS_CONSTANTS } from "./constants";
import { Sandbox, DimensionalLevel } from "./sandbox";
import { EvolutionEngine } from "./evolution";

export interface CycleResult {
  vramSnapshot: string;
  metrics: SystemMetrics;
  systemHeader: string;
  detectedCommands: string[];
  sandboxStatus: any;
  availableTools: string[];
  physicalLog: string[];
}

/**
 * The AiosHost is the absolute authority of the physical world.
 */
export class AiosHost {
  private vram: VRAM;
  private metabolism: Metabolism;
  private sandbox: Sandbox;
  private evolution: EvolutionEngine;
  private id: string;
  private lastErrors: string[] = [];

  constructor(id: string = "genesis") {
    this.id = id;
    this.vram = new VRAM();
    this.metabolism = new Metabolism();
    this.sandbox = new Sandbox();
    this.evolution = new EvolutionEngine();
  }

  public processCycle(agentOutput: string, tokensConsumed: number): CycleResult {
    this.lastErrors = [];
    this.metabolism.consume(tokensConsumed);

    // 1. Check for invalid protocol formats (e.g. ```protocol)
    if (agentOutput.includes('```protocol') || (agentOutput.includes('action:') && !agentOutput.includes('[COMMAND:'))) {
      this.lastErrors.push("INVALID_PHYSICAL_PROTOCOL_FORMAT");
    }

    const screenContent = this.extractScreenContent(agentOutput);
    if (screenContent !== null) {
      this.vram.project(screenContent);
    }

    const rawCommands = this.scanForCommands(agentOutput);
    const validatedCommands = rawCommands.filter(cmd => {
      const ok = this.sandbox.validateIntent(cmd);
      if (!ok) this.lastErrors.push(`SANDBOX_VIOLATION: ${cmd.split('(')[0]}`);
      return ok;
    });

    if (rawCommands.length > 0 && validatedCommands.length === 0 && this.lastErrors.length === 0) {
      this.lastErrors.push("COMMAND_VALIDATION_FAILED");
    }

    // Execute Evolution Commands
    for (const cmd of validatedCommands) {
      if (cmd.startsWith('WRITE_FILE')) {
        const nameMatch = cmd.match(/name="([^"]+)"/);
        const contentMatch = cmd.match(/content="([^"]+)"/);
        if (nameMatch && contentMatch) {
          this.evolution.writeFile(nameMatch[1], contentMatch[1]);
        } else {
          this.lastErrors.push("MALFORMED_IO_COMMAND");
        }
      }

      if (cmd.startsWith('CREATE_TOOL')) {
        const nameMatch = cmd.match(/name="([^"]+)"/);
        const logicMatch = cmd.match(/logic="([^"]+)"/);
        if (nameMatch && logicMatch) {
          this.evolution.registerTool(nameMatch[1], logicMatch[1]);
        } else {
          this.lastErrors.push("MALFORMED_EVOLUTION_COMMAND");
        }
      }

      if (cmd.startsWith('SPAWN')) {
        const roleMatch = cmd.match(/role="([^"]+)"/);
        const role = roleMatch ? roleMatch[1] : 'worker';
        try {
          this.sandbox.registerSubAgent(Math.random().toString(36).substr(2, 9), role);
        } catch (e) {
          this.lastErrors.push("RESOURCE_EXHAUSTED: SPAWN_LIMIT");
        }
      }
    }

    return {
      vramSnapshot: this.vram.getSnapshot(),
      metrics: this.metabolism.getMetrics(),
      systemHeader: this.getEnhancedHeader(),
      detectedCommands: validatedCommands,
      sandboxStatus: this.sandbox.getStatus(),
      availableTools: this.evolution.getAvailableTools(),
      physicalLog: this.lastErrors
    };
  }

  private getEnhancedHeader(): string {
    const base = this.metabolism.getSystemHeader();
    const tools = this.evolution.getAvailableTools();
    const logs = this.lastErrors.length > 0 ? `\nPHYSICAL_LOG: ${this.lastErrors.join(', ')}` : '';
    return `${base}\nEVOLVED_TOOLS: ${tools.length > 0 ? tools.join(', ') : 'NONE'}${logs}`;
  }

  public creatorIntervene(action: (host: AiosHost, sandbox: Sandbox, evolution: EvolutionEngine) => void): void {
    action(this, this.sandbox, this.evolution);
  }

  private extractScreenContent(output: string): string | null {
    const { SCREEN_START, SCREEN_END } = PHYSICS_CONSTANTS.PROTOCOL;
    const startIndex = output.indexOf(SCREEN_START);
    if (startIndex === -1) return null;
    const contentStart = startIndex + SCREEN_START.length;
    const endIndex = output.indexOf(SCREEN_END, contentStart);
    return endIndex === -1 ? output.substring(contentStart).trim() : output.substring(contentStart, endIndex).trim();
  }

  private scanForCommands(output: string): string[] {
    const commandRegex = /\[COMMAND:\s*([^\]]+)\]/g;
    const matches = [];
    let match;
    while ((match = commandRegex.exec(output)) !== null) {
      matches.push(match[1]);
    }
    return matches;
  }

  public getVRAM() { return this.vram; }
  public getMetabolism() { return this.metabolism; }
}
