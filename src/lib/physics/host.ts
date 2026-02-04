import { VRAM } from "./vram";
import { Metabolism, SystemMetrics } from "./metabolism";
import { Sandbox } from "./sandbox";
import { EvolutionEngine } from "./evolution";
import * as fs from 'fs';
import * as path from 'path';

export interface CycleResult {
  vramSnapshot: string;
  metrics: SystemMetrics;
  systemHeader: string;
  detectedCommands: string[];
  sandboxStatus: any;
  availableTools: string[];
  physicalLog: string[];
}

export class AiosHost {
  private vram: VRAM;
  private metabolism: Metabolism;
  private sandbox: Sandbox;
  private evolution: EvolutionEngine;
  private statePath: string;
  
  private lastReportedEntropy: number = -1;
  private physicalLog: string[] = [];

  constructor(id: string = "genesis") {
    this.statePath = path.join(process.cwd(), 'src', 'civilization', `.host_${id}_state.json`);
    this.vram = new VRAM();
    this.metabolism = new Metabolism();
    this.sandbox = new Sandbox();
    this.evolution = new EvolutionEngine();
    
    this.loadState();
  }

  private saveState() {
    const state = {
      vram: (this.vram as any).buffer,
      tokens: this.metabolism.getTokens(),
      subAgents: this.sandbox.getSubAgents(),
      tools: this.evolution.getTools(),
    };
    fs.writeFileSync(this.statePath, JSON.stringify(state, null, 2));
  }

  private loadState() {
    if (fs.existsSync(this.statePath)) {
      try {
        const state = JSON.parse(fs.readFileSync(this.statePath, 'utf8'));
        if (state.vram) (this.vram as any).buffer = state.vram;
        if (state.tokens !== undefined) this.metabolism.setTokens(state.tokens);
        if (state.subAgents) this.sandbox.setSubAgents(state.subAgents);
        if (state.tools) this.evolution.setTools(state.tools);
      } catch (e) {
        console.error("Physical Corruption: Resetting Dimension.");
      }
    }
  }

  public sync() {
    this.saveState();
  }

  // --- CLEAN API FOR TOOLS ---

  public writeFile(name: string, content: string) {
    const res = this.evolution.writeFile(name, content);
    this.physicalLog.push(res);
    this.saveState();
  }

  public readFile(name: string) {
    const content = this.evolution.readFile(name);
    this.physicalLog.push(`File [${name}] read.`);
    return content;
  }

  public projectView(content: string) {
    this.vram.project(content);
    this.physicalLog.push("VRAM updated.");
    this.saveState();
  }

  public createTool(name: string, logic: string) {
    const res = this.evolution.registerTool(name, logic);
    this.physicalLog.push(res);
    this.saveState();
  }

  public spawnSubAgent(role: string) {
    const res = this.sandbox.spawn(role); // Need to check if sandbox has spawn
    this.physicalLog.push(`Sub-Agent [${role}] request processed.`);
    this.saveState();
    return res;
  }

  // --- CYCLE MANAGEMENT ---

  public processCycle(agentOutput: string, tokensConsumed: number): CycleResult {
    this.metabolism.consume(tokensConsumed);

    const metrics = this.metabolism.getMetrics();
    const currentEntropyMilestone = Math.floor(metrics.entropyLevel * 10);
    const hasMilestone = currentEntropyMilestone !== this.lastReportedEntropy || metrics.lifeStatus !== 'ACTIVE';

    if (hasMilestone) this.lastReportedEntropy = currentEntropyMilestone;

    const result = {
      vramSnapshot: this.vram.getSnapshot(),
      metrics,
      systemHeader: this.getOptimizedContext(hasMilestone),
      detectedCommands: [],
      sandboxStatus: this.sandbox.getStatus(),
      availableTools: this.evolution.getAvailableTools(),
      physicalLog: [...this.physicalLog]
    };

    // Clear log after reporting to context
    this.physicalLog = [];
    this.saveState();

    return result;
  }

  private getOptimizedContext(showMetrics: boolean): string {
    let context = "";
    if (this.physicalLog.length > 0) {
      context += `\n<host_feedback>\n${this.physicalLog.join('\n')}\n</host_feedback>`;
    }
    if (showMetrics) {
      context += `\n${this.metabolism.getSystemHeader()}`;
    }
    const tools = this.evolution.getAvailableTools();
    context += `\n[EVOLVED_TOOLS]: ${tools.length > 0 ? tools.join(', ') : 'NONE'}`;
    return context.trim();
  }

  public getVRAM() { return this.vram; }
  public getMetabolism() { return this.metabolism; }
}
