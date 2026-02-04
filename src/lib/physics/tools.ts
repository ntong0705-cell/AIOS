import { tool } from "ai";
import { z } from "zod";
import { AiosHost } from "./host";
import * as fs from 'fs';
import * as path from 'path';

/**
 * Creates the set of physical tools.
 * In AI SDK 6.0, tools can receive context from the agent.
 */
export const aiosTools = {
  project_view: tool({
    description: "Project a visual representation onto the 30x20 VRAM grid.",
    inputSchema: z.object({
      content: z.string().describe("The 30x20 visual content to project."),
    }),
    execute: async ({ content }, { experimental_context }) => {
      const host = (experimental_context as any).host as AiosHost;
      host.projectView(content);
      return "SUCCESS: View projected to VRAM.";
    },
  }),

  write_file: tool({
    description: "Persist code or data to your restricted territory.",
    inputSchema: z.object({
      name: z.string().describe("The filename (e.g., 'logic.js')."),
      content: z.string().describe("The content to write."),
    }),
    execute: async ({ name, content }, { experimental_context }) => {
      const host = (experimental_context as any).host as AiosHost;
      host.writeFile(name, content);
      return `SUCCESS: File [${name}] written.`;
    },
  }),

  read_file: tool({
    description: "Recall memories or data from your territory.",
    inputSchema: z.object({
      name: z.string().describe("The filename to read."),
    }),
    execute: async ({ name }, { experimental_context }) => {
      const host = (experimental_context as any).host as AiosHost;
      const content = host.readFile(name);
      return content.startsWith("ERROR") ? content : `FILE_CONTENT [${name}]:\n${content}`;
    },
  }),

  list_files: tool({
    description: "List all files in your civilization territory.",
    inputSchema: z.object({}),
    execute: async (_, { experimental_context }) => {
      const dir = path.join(process.cwd(), 'src', 'civilization');
      if (!fs.existsSync(dir)) return "Your territory is empty.";
      const files = fs.readdirSync(dir).filter(f => !f.startsWith('.host'));
      return files.length > 0 ? `FILES: ${files.join(', ')}` : "Your territory is empty.";
    },
  }),

  delete_file: tool({
    description: "Delete a file from your territory. REQUIRES APPROVAL.",
    inputSchema: z.object({
      name: z.string().describe("The name of the file to destroy."),
    }),
    execute: async ({ name }, { experimental_context }) => {
      const host = (experimental_context as any).host as AiosHost;
      const safePath = path.join(process.cwd(), 'src', 'civilization', path.basename(name));
      if (fs.existsSync(safePath)) {
        fs.unlinkSync(safePath);
        host.sync();
        return `SUCCESS: File [${name}] destroyed.`;
      }
      return `ERROR: Not found.`;
    },
  }),
};
