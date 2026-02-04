import * as fs from 'fs';
import * as path from 'path';

export class EvolutionEngine {
  private baseDir: string;
  private tools: Map<string, string> = new Map();

  constructor() {
    this.baseDir = path.join(process.cwd(), 'src', 'civilization');
  }

  public getTools() { return Array.from(this.tools.entries()); }
  public setTools(entries: [string, string][]) { this.tools = new Map(entries); }

  /**
   * Allows GOD to write to its restricted territory.
   */
  public writeFile(fileName: string, content: string): string {
    const safePath = path.join(this.baseDir, path.basename(fileName));
    fs.writeFileSync(safePath, content, 'utf8');
    return `FILE_WRITTEN: ${fileName}`;
  }

  /**
   * Projects a file's content (or part of it) to the Agent.
   */
  public readFile(fileName: string): string {
    const safePath = path.join(this.baseDir, path.basename(fileName));
    if (!fs.existsSync(safePath)) return "ERROR: FILE_NOT_FOUND";
    return fs.readFileSync(safePath, 'utf8');
  }

  /**
   * Registers a piece of logic as a reusable tool.
   */
  public registerTool(name: string, logic: string): string {
    // In a real implementation, we might use new Function() or an evaluator.
    // For now, we store the definition for the AI Connector to handle.
    this.tools.set(name, logic);
    return `TOOL_EVOLVED: ${name}`;
  }

  public getAvailableTools(): string[] {
    return Array.from(this.tools.keys());
  }
}
