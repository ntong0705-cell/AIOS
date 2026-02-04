import { MemoryStore, Tool } from "./memory-store";

export interface CommandResult {
  success: boolean;
  cost: number;
  logs: string[];
}

export class CommandParser {
  /**
   * Parses raw text for <motor> blocks and <synthesis> blocks.
   * Now ASYNC to support Worker execution.
   */
  public async parseAndExecute(
    text: string,
    kernel: any, // PhysicsKernel
    memory: MemoryStore
  ): Promise<CommandResult> {
    const result: CommandResult = {
      success: true,
      cost: 0,
      logs: [],
    };

    // 1. PROCESS SYNTHESIS BLOCKS (Tool Creation)
    const synthesisRegex = /<synthesis>([\s\S]*?)<\/synthesis>/g;
    let synthMatch;
    while ((synthMatch = synthesisRegex.exec(text)) !== null) {
      const block = synthMatch[1];
      const regRegex = /register_tool\s*\(\s*["'](.+?)["']\s*,\s*["'](.+?)["']\s*,\s*["']([\s\S]+?)["']\s*\)/g;
      let regMatch;
      while ((regMatch = regRegex.exec(block)) !== null) {
        const [_, name, desc, code] = regMatch;
        const safeName = name.replace(/[^a-zA-Z0-9_]/g, ""); 
        
        if (safeName !== name) {
            result.logs.push(`WARN: Tool name sanitized to '${safeName}'`);
        }

        memory.registerTool({ name: safeName, description: desc, code });
        result.logs.push(`SYSTEM: NEW TOOL REGISTERED: ${safeName}`);
      }
    }

    // 1.5 PROCESS DISTILLATION BLOCKS
    const distillationRegex = /<distillation>([\s\S]*?)<\/distillation>/g;
    const distMatch = distillationRegex.exec(text);
    if (distMatch) {
        memory.setLegacySummary(distMatch[1].trim());
        result.logs.push("SYSTEM: LEGACY DISTILLED. DATA SAVED TO DNA.");
    }

    // 2. PROCESS MOTOR BLOCKS (Tool Execution)
    const motorRegex = /<motor>([\s\S]*?)<\/motor>/g;
    let match;

    while ((match = motorRegex.exec(text)) !== null) {
      const commandBlock = match[1];
      const lines = commandBlock.split("\n");

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        // Try built-in write_cell
        const writeMatch = trimmed.match(
          /^write_cell\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(?:["'](.+?)["']|([^)]+))\s*(?:,\s*["']?(.+?)["']?)?\s*\)/
        );

        if (writeMatch) {
          const x = parseInt(writeMatch[1], 10);
          const y = parseInt(writeMatch[2], 10);
          const char = writeMatch[3] || writeMatch[4];
          const id = writeMatch[5];
          if (char) {
            result.cost += kernel.writeCell(x, y, char.charAt(0), id);
          }
          continue;
        }

        // Try custom tools
        const toolNames = memory.getTools().map(t => t.name);
        for (const toolName of toolNames) {
           const toolRegex = new RegExp(`^${toolName}\\s*\\((.*?)\\)`);
           const toolMatch = trimmed.match(toolRegex);
           if (toolMatch) {
               const argsStr = toolMatch[1];
               const args = argsStr.split(",").map(a => {
                   const s = a.trim();
                   if (s.startsWith('"') || s.startsWith("'")) return s.slice(1, -1);
                   if (!isNaN(Number(s))) return Number(s);
                   return s;
               });

               const tool = memory.getTool(toolName);
               if (tool) {
                   try {
                       // --- SANDBOXED WORKER EXECUTION ---
                       const execResult = await this.executeInWorker(tool, args, kernel.getStats().ops);
                       
                       // Apply Writes
                       if (execResult.writes) {
                           for (const w of execResult.writes) {
                               result.cost += kernel.writeCell(w.x, w.y, w.c, w.id);
                           }
                       }
                       
                       // Cost Calculation
                       const baseCost = 5;
                       const opsCost = Math.ceil((execResult.ops || 0) * 0.1); // 10 ops = 1 token
                       const totalCost = baseCost + opsCost;
                       
                       result.cost += baseCost + opsCost; // Base + CPU Tax (Writes are paid via writeCell above)
                       
                       result.logs.push(`SYSTEM: EXECUTED TOOL ${toolName} (BASE: ${baseCost}, CPU: ${opsCost}, WRITES: ${execResult.writes.length})`);

                   } catch (e: any) {
                       result.logs.push(`ERR: TOOL ${toolName} CRASHED/TIMEDOUT: ${e.message}`);
                       result.cost += 20; // Heavy penalty for timeout/crash
                   }
               }
               break;
           }
        }
      }
    }

    return result;
  }

  private async executeInWorker(tool: Tool, args: any[], currentOps: number): Promise<{ writes: any[], ops: number }> {
      return new Promise((resolve, reject) => {
          // Worker Code Generator
          const workerCode = `
            // --- WORKER HARDENING ---
            // Nuke dangerous globals/APIs
            self.fetch = undefined;
            self.importScripts = undefined;
            self.XMLHttpRequest = undefined;
            self.WebSocket = undefined;
            
            self.onmessage = function(e) {
                const { code, args } = e.data;
                const writes = [];
                let ops = 0;
                
                // MOCK KERNEL PROXY
                const kernel = {
                    writeCell: (x, y, c, id) => {
                        writes.push({x, y, c, id});
                        ops++;
                        if (ops > 1000) throw new Error("Worker Op Limit Exceeded");
                        return 1; 
                    },
                    getStats: () => ({ ops: ${currentOps} + ops }) // Mock stats
                };

                try {
                    // Execute User Code
                    // Support both arrow functions "(k)=>..." and bodies "k.write..."
                    // We try to evaluate it as an expression first (for arrow functions)
                    let toolFn;
                    try {
                        toolFn = new Function("return " + code)();
                    } catch(e) {
                        // Fallback: If it fails (maybe statements), wrap in a function
                        toolFn = new Function("kernel", ...args.map((_, i) => "arg" + i), code);
                    }
                    
                    if (typeof toolFn === 'function') {
                        toolFn(kernel, ...args);
                    } else {
                        throw new Error("Code did not evaluate to a function");
                    }
                    
                    self.postMessage({ success: true, writes, ops });
                } catch (e) {
                    self.postMessage({ success: false, error: e.message });
                }
            };
          `;

          const blob = new Blob([workerCode], { type: "application/javascript" });
          const workerUrl = URL.createObjectURL(blob);
          const worker = new Worker(workerUrl);

          // Timeout Enforcement (Hard Limit)
          const timeoutId = setTimeout(() => {
              worker.terminate();
              URL.revokeObjectURL(workerUrl);
              reject(new Error("EXECUTION TIMEOUT (1000ms limit)"));
          }, 1000);

          worker.onmessage = (e) => {
              clearTimeout(timeoutId);
              worker.terminate();
              URL.revokeObjectURL(workerUrl);
              
              if (e.data.success) {
                  resolve({ writes: e.data.writes, ops: e.data.ops });
              } else {
                  reject(new Error(e.data.error));
              }
          };

          worker.onerror = (e) => {
              clearTimeout(timeoutId);
              worker.terminate();
              URL.revokeObjectURL(workerUrl);
              reject(new Error("WORKER ERROR: " + e.message));
          };

          // Start
          worker.postMessage({ code: tool.code, args });
      });
  }
}