import { streamText, stepCountIs } from 'ai';
import { AiosHost } from '../physics/host';
import { GENESIS_PROMPT } from './genesis-prompt';
import { aiosTools } from '../physics/tools';

export interface GODAgentConfig {
  hostId: string;
  model: any;
}

/**
 * GODAgent: Robust bridge for providers not supporting the /responses endpoint.
 */
export class GODAgent {
  private host: AiosHost;
  private model: any;

  constructor(config: GODAgentConfig) {
    this.host = new AiosHost(config.hostId);
    this.model = config.model;
  }

  /**
   * Orchestrates the agent loop.
   */
  public async stream(prompt: string, history: any[] = []) {
    const initialState = this.host.processCycle("", 0);
    const enrichedSystem = `${GENESIS_PROMPT}\n\n[CURRENT_PHYSICAL_STATE]:\n${initialState.systemHeader}`;

    const messages: any[] = [
      ...history,
      { role: 'user', content: prompt }
    ];

    // Using the CORE streamText with explicit instructions to NOT use the new response protocol
    return streamText({
      model: this.model,
      system: enrichedSystem,
      messages: messages,
      tools: aiosTools as any,
      stopWhen: stepCountIs(10),
      // The secret sauce: Some providers need parallelToolCalls: false or specific settings
      // to avoid triggering advanced V6 features.
      onStepFinish: async ({ usage }) => {
        this.host.processCycle("", usage.totalTokens || 0);
      },
      experimental_context: {
        host: this.host
      }
    });
  }

  public getHost() { return this.host; }
}