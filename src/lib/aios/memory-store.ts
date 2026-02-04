export interface Tool {
  name: string;
  code: string; // The JS implementation
  description: string;
}

export interface DNA {
  version: number;
  systemPrompt: string;
  protocols: Record<string, string>; // e.g., "B" -> "Box"
  legacySummary?: string; // Summary from previous generation
}

export class MemoryStore {
  private tools: Map<string, Tool> = new Map();
  private dna: DNA;

  constructor(initialPrompt: string) {
    this.dna = {
      version: 1,
      systemPrompt: initialPrompt,
      protocols: {},
    };
  }

  public incrementGeneration() {
      this.dna.version++;
  }

  public setLegacySummary(summary: string) {
      this.dna.legacySummary = summary;
  }

  // --- TOOLBOX ---
  public registerTool(tool: Tool) {
    this.tools.set(tool.name, tool);
  }

  public getTools(): Tool[] {
    return Array.from(this.tools.values());
  }

  public getTool(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  // --- DNA ---
  public updateDNA(newPrompt: string) {
    this.dna.systemPrompt = newPrompt;
    this.dna.version++;
  }

  public addProtocol(key: string, value: string) {
    this.dna.protocols[key] = value;
  }

  public getDNA(): DNA {
    return this.dna;
  }

  // --- PERSISTENCE (MOCK) ---
  // In a real app, this would use LocalStorage or a Database
  public serialize(): string {
      return JSON.stringify({
          tools: Array.from(this.tools.entries()),
          dna: this.dna
      });
  }

  public deserialize(data: string) {
      try {
          const parsed = JSON.parse(data);
          
          // Validation: Check if tools is an array
          if (Array.isArray(parsed.tools)) {
             this.tools = new Map(parsed.tools);
          } else {
             console.error("MemoryStore: Invalid tools format, resetting.");
             this.tools = new Map();
          }

          // Validation: Check DNA structure
          if (parsed.dna && typeof parsed.dna.version === 'number') {
              this.dna = parsed.dna;
          } else {
              console.error("MemoryStore: Invalid DNA format, resetting.");
              // Keep default DNA (version 1)
          }
      } catch (e) {
          console.error("MemoryStore: Deserialization failed", e);
          // Fallback to fresh state is handled by the caller/constructor defaults
      }
  }
}
