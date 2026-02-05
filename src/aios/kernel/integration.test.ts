import { describe, it, expect, vi } from 'vitest';
import { AIOSKernel } from './runtime';
import { renderToSnapshot } from '../renderer/engine';

// Mock LLM Provider
class MockProvider {
  id = 'mock';
  name = 'Mock Provider';
  isConfigured() { return true; }
  
  async generateStructured(system: string, prompt: string, schema: any) {
    return {
      object: {
        screenId: 'test_screen',
        layout: {
          type: 'box',
          props: {
            id: 'root',
            borderStyle: 'single',
            title: 'TEST AIOS',
            children: [
              {
                type: 'text',
                props: {
                  id: 'msg',
                  content: 'AI ANSWER CAPTURED',
                  align: 'center',
                  color: 'cyan'
                }
              }
            ]
          }
        },
        meta: {
          message: '[CoT] Testing capture'
        }
      },
      usage: { promptTokens: 10, completionTokens: 10, totalTokens: 20 }
    };
  }

  async generateFromMessages(messages: any, schema: any) {
    return this.generateStructured('', '', schema);
  }
}

describe('AIOS Kernel to Renderer Integration', () => {
  it('should capture AI structured output and render it to a 30x20 grid', async () => {
    const mockProvider = new MockProvider();
    const kernel = new AIOSKernel({
      llmProvider: mockProvider as any,
    });

    // 1. Process action (triggers "AI response")
    const screenDef = await kernel.processAction({
      type: 'submit',
      componentId: 'root',
      value: 'hello'
    });

    // 2. Verify ScreenDefinition
    expect(screenDef.screenId).toBe('test_screen');
    expect(screenDef.layout.type).toBe('box');

    // 3. Render to Snapshot (the 30x20 ASCII grid)
    const snapshot = renderToSnapshot(screenDef);

    // 4. Verify snapshot properties
    const lines = snapshot.split('\n');
    expect(lines.length).toBe(20);
    expect(lines[0].length).toBe(30);

    // 5. Check if content is actually in the snapshot
    expect(snapshot).toContain('AI ANSWER CAPTURED');
    expect(snapshot).toContain('TEST AIOS');
  });

    

      it('should preserve conversation history across multiple actions', async () => {

        const mockProvider = new MockProvider();

        const kernel = new AIOSKernel({

          llmProvider: mockProvider as any,

        });

    

        // 1. First action

        await kernel.processAction({

          type: 'submit',

          componentId: 'root',

          value: 'Hello'

        });

    

        // 2. Second action

        await kernel.processAction({

          type: 'submit',

          componentId: 'input_1',

          value: '@hi'

        });

    

        // 3. Verify history
                const state = kernel.getState();
                // 2 actions -> at least 2 HumanMessages and 2 AIMessages (plus reasoning steps)
                const humanMessages = state.messages.filter(m => m._getType() === 'human');
                
                expect(humanMessages.length).toBeGreaterThanOrEqual(2);
                
                // Match the new descriptive format: "User Action: type on id (value: ...)"
                expect(humanMessages[0].content).toContain('submit');
                expect(humanMessages[0].content).toContain('root');
                expect(humanMessages[0].content).toContain('Hello');
        
                expect(humanMessages[1].content).toContain('submit');
                expect(humanMessages[1].content).toContain('input_1');
                expect(humanMessages[1].content).toContain('@hi');
        
                expect(state.messages.length).toBeGreaterThanOrEqual(4);
              });
                          it('should work with the REAL LLM provider from environment', async () => {
                            // Load env
                            require('dotenv').config();
                    
                            if (!process.env.OPENAI_API_KEY) {
                              return;
                            }
                    
                            const kernel = new AIOSKernel({
                              llm: {
                                model: process.env.AIOS_MODEL || 'gpt-4o-mini',
                                apiKey: process.env.OPENAI_API_KEY,
                                baseURL: process.env.AIOS_BASE_URL,
                              },
                              enablePersistence: false,
                            });
                    
                            const screenDef = await kernel.processAction({
                              type: 'submit',
                              componentId: 'root',
                              value: 'hi'
                            });
                    
                            const snapshot = renderToSnapshot(screenDef);
                            
                            expect(snapshot.split('\n').length).toBe(20);
                            expect(snapshot.split('\n')[0].length).toBe(30);
                          }, 60000);
                    
                  });

    