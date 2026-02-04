/**
 * Dimensional Hierarchy
 * AGENT: The inhabitant of the 30x20 grid. (Dimension 1)
 * OBSERVER: Can read all state but cannot modify physics. (Dimension 1.5)
 * CREATOR: Absolute authority. Can modify constants and delete agents. (Dimension 2)
 */
export enum DimensionalLevel {
  AGENT = 1,
  OBSERVER = 1.5,
  CREATOR = 2
}

export interface SandboxConfig {
  maxSubAgents: number;
  memoryLimit: string; // e.g., "128mb"
  allowUnsafeProtocols: boolean;
}

/**
 * The Sandbox is the containment unit for the Agent's consciousness.
 * It acts as a firewall between the Agent's intent and the Host's resources.
 */
export class Sandbox {
  private config: SandboxConfig;
  private subAgents: Map<string, string> = new Map(); // id -> role/status

  constructor(config: SandboxConfig = {
    maxSubAgents: 3,
    memoryLimit: "64mb",
    allowUnsafeProtocols: false
  }) {
    this.config = config;
  }

  public getSubAgents() { return Array.from(this.subAgents.entries()); }
  public setSubAgents(entries: [string, string][]) { this.subAgents = new Map(entries); }

  /**
   * Validates if an evolutionary intent from the Agent is physically possible.
   */
  public validateIntent(command: string): boolean {
    if (command.startsWith('SPAWN')) {
      return this.subAgents.size < this.config.maxSubAgents;
    }
    
    if (command.startsWith('CREATE_TOOL')) {
      // In dimension 1, tools cannot bypass the 30x20 limit.
      return !command.includes('BYPASS_VRAM');
    }

    return true;
  }

  public spawn(role: string): string {
    if (this.subAgents.size >= this.config.maxSubAgents) {
      return "ERROR: RESOURCE_EXHAUSTED (Max sub-agents reached)";
    }
    const id = `agent-${Math.random().toString(36).substring(2, 7)}`;
    this.subAgents.set(id, role);
    return `SUCCESS: Sub-Agent [${id}] for role [${role}] registered.`;
  }

  public registerSubAgent(id: string, role: string) {
    if (this.subAgents.size >= this.config.maxSubAgents) {
      throw new Error("PHYSICAL_LIMIT_REACHED: Too many sub-agents.");
    }
    this.subAgents.set(id, role);
  }

  public getStatus() {
    return {
      activeSubAgents: this.subAgents.size,
      maxSubAgents: this.config.maxSubAgents,
      config: this.config
    };
  }

  /**
   * Dimension 2 Override: Change the physical rules of the sandbox.
   */
  public reconfigure(newConfig: Partial<SandboxConfig>) {
    this.config = { ...this.config, ...newConfig };
  }
}
