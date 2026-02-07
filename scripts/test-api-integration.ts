/**
 * AIOS API Integration Test Script
 *
 * Manual verification script for testing the TML Agent API integration.
 * This script creates a TMLAgent, sends a test message, and displays
 * the results including TML content, snapshot, and metabolic data.
 *
 * ## Prerequisites
 *
 * Ensure you have set one of the following environment variables:
 * - `SILICONFLOW_API_KEY` - Your SiliconFlow API key (优先)
 * - `OPENAI_API_KEY` - Your OpenAI API key
 * - `NVIDIA_API_KEY` - Your NVIDIA API key
 *
 * ## How to Run
 *
 * ### Option 1: Using tsx (recommended)
 * ```bash
 * npx tsx scripts/test-api-integration.ts
 * ```
 *
 * ### Option 2: Using ts-node
 * ```bash
 * npx ts-node --esm scripts/test-api-integration.ts
 * ```
 *
 * ### Option 3: Using Node.js with tsx loader
 * ```bash
 * node --import=tsx scripts/test-api-integration.ts
 * ```
 */

import { createTMLAgent, createTMLSession, type TMLOutput } from '../src/aios/kernel/agent-tml';
import type { ISession } from '../src/aios/protocol/core';
import { config } from 'dotenv';

// Load environment variables from .env.local
config({ path: '.env.local' });

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
};

/**
 * Print a section header
 */
function printHeader(title: string): void {
  console.log('');
  console.log(`${colors.cyan}${'='.repeat(60)}${colors.reset}`);
  console.log(`${colors.bright}${colors.cyan}  ${title}${colors.reset}`);
  console.log(`${colors.cyan}${'='.repeat(60)}${colors.reset}`);
}

/**
 * Print a labeled value
 */
function printLabel(label: string, value: string, color: string = colors.white): void {
  console.log(`${colors.bright}${label}:${colors.reset} ${color}${value}${colors.reset}`);
}

/**
 * Print a pass/fail indicator
 */
function printStatus(label: string, passed: boolean, details?: string): void {
  const status = passed
    ? `${colors.green}✓ PASS${colors.reset}`
    : `${colors.red}✗ FAIL${colors.reset}`;
  const detailStr = details ? ` ${colors.gray}(${details})${colors.reset}` : '';
  console.log(`  ${status} ${colors.bright}${label}${colors.reset}${detailStr}`);
}

/**
 * Print a box with content (simulated terminal output)
 */
function printBox(title: string, content: string, width: number = 58): void {
  const border = '─'.repeat(width);
  console.log(`${colors.cyan}┌${border}┐${colors.reset}`);
  console.log(`${colors.cyan}│${colors.reset} ${colors.bright}${title.padEnd(width - 1)}${colors.cyan}│${colors.reset}`);
  console.log(`${colors.cyan}├${border}┤${colors.reset}`);

  const lines = content.split('\n');
  for (const line of lines.slice(0, 20)) { // Limit to 20 lines
    const truncated = line.length > width - 2 ? line.slice(0, width - 5) + '...' : line;
    const padded = truncated.padEnd(width - 1);
    console.log(`${colors.cyan}│${colors.reset} ${padded}${colors.cyan}│${colors.reset}`);
  }

  if (lines.length > 20) {
    const msg = `... ${lines.length - 20} more lines ...`;
    const padded = msg.padEnd(width - 1);
    console.log(`${colors.cyan}│${colors.reset} ${colors.gray}${padded}${colors.cyan}│${colors.reset}`);
  }

  console.log(`${colors.cyan}└${border}┘${colors.reset}`);
}

/**
 * Main test function
 */
async function main(): Promise<void> {
  console.log(`${colors.bright}${colors.magenta}`);
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║           AIOS API Integration Test                          ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log(`${colors.reset}`);

  // Check for API key (优先检查 SILICONFLOW_API_KEY)
  const apiKey = process.env.SILICONFLOW_API_KEY || process.env.OPENAI_API_KEY || process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    console.error(`${colors.red}Error: No API key found.${colors.reset}`);
    console.error(`${colors.yellow}Please set SILICONFLOW_API_KEY, OPENAI_API_KEY, or NVIDIA_API_KEY environment variable.${colors.reset}`);
    process.exit(1);
  }

  printLabel('API Key', '✓ Found', colors.green);
  const provider = process.env.SILICONFLOW_API_KEY ? 'SiliconFlow' : (process.env.OPENAI_API_KEY ? 'OpenAI' : 'NVIDIA');
  printLabel('Provider', provider, colors.cyan);

  let agent: ReturnType<typeof createTMLAgent> | undefined;
  let session: ISession | undefined;
  let output: TMLOutput | undefined;

  try {
    // ==========================================
    // Test 1: Create TML Agent
    // ==========================================
    printHeader('Test 1: Create TML Agent');

    // 使用环境变量中的配置，或默认使用 SiliconFlow 的 MiniMax-M2.1 模型
    agent = createTMLAgent({
      model: process.env.SILICONFLOW_MODEL || 'Pro/MiniMaxAI/MiniMax-M2.1',
      temperature: 0.7,
      maxTokens: 2048,
      verbose: true,
    });

    const config = agent.getConfig();
    printStatus('Agent Created', true);
    printLabel('  Model', config.model);
    printLabel('  Temperature', String(config.temperature));
    printLabel('  Max Tokens', String(config.maxTokens));

    // ==========================================
    // Test 2: Create Session
    // ==========================================
    printHeader('Test 2: Create TML Session');

    session = agent.createSession({
      theme: 'dark',
      debug: true,
    });

    printStatus('Session Created', true);
    printLabel('  Session ID', session.id);
    printLabel('  Turn Count', String(session.turnCount));

    // Check for TML state
    const hasTML = 'tml' in session && session.tml !== undefined;
    printStatus('TML State Initialized', hasTML);

    if (hasTML && session.tml) {
      printLabel('  Initial Content', session.tml.content.slice(0, 50) + '...');
    }

    // ==========================================
    // Test 3: Process Message
    // ==========================================
    printHeader('Test 3: Process User Message');

    const testMessage = 'Hello, show me a simple status box.';
    printLabel('Input', `"${testMessage}"`, colors.yellow);
    console.log(`${colors.dim}Sending request to API...${colors.reset}`);

    const startTime = Date.now();
    output = await agent.process({
      message: testMessage,
      session: session,
    });
    const duration = Date.now() - startTime;

    printStatus('API Response Received', output.success, `${duration}ms`);

    if (!output.success) {
      throw new Error(output.error || 'Unknown error');
    }

    // ==========================================
    // Test 4: Verify TML Output
    // ==========================================
    printHeader('Test 4: TML Output Analysis');

    // Actions
    printStatus('Actions Generated', output.actions.length > 0);
    output.actions.forEach((action, i) => {
      printLabel(`  Action ${i + 1}`, `${action.type}`);
    });

    // TML State
    if (output.tmlState) {
      printStatus('TML State Present', true);
      printLabel('  Content Length', `${output.tmlState.content.length} chars`);
      printLabel('  Snapshot Length', `${output.tmlState.snapshot.length} chars`);
      printLabel('  ANSI Length', `${output.tmlState.ansi.length} chars`);

      // Metadata
      const meta = output.tmlState.metadata;
      printLabel('  Pixel Density', `${meta.pixelDensity.toFixed(2)}`);
      printLabel('  Visual Heat', `${meta.visualHeat.toFixed(2)}`);
      printLabel('  Last Updated', new Date(meta.lastUpdated).toISOString());
    } else {
      printStatus('TML State Present', false);
    }

    // ==========================================
    // Test 5: Display Results
    // ==========================================
    printHeader('Test 5: Output Display');

    if (output.tmlState) {
      // TML Content
      printBox('TML Content', output.tmlState.content);

      // Snapshot (30x20 grid)
      printBox('Terminal Snapshot (30x20)', output.tmlState.snapshot);

      // ANSI Output
      console.log('');
      console.log(`${colors.bright}ANSI Output:${colors.reset}`);
      console.log(`${colors.gray}${'─'.repeat(60)}${colors.reset}`);
      console.log(output.tmlState.ansi);
      console.log(`${colors.gray}${'─'.repeat(60)}${colors.reset}`);
    }

    // ==========================================
    // Test 6: Session Updates
    // ==========================================
    printHeader('Test 6: Session State Verification');

    const updatedSession = output.session;
    printStatus('Turn Incremented', updatedSession.turnCount === 1);
    printLabel('  New Turn Count', String(updatedSession.turnCount));

    printStatus('History Updated', updatedSession.history.length >= 2);
    printLabel('  Message Count', String(updatedSession.history.length));

    const lastMessage = updatedSession.history[updatedSession.history.length - 1];
    printStatus('Assistant Response Added', lastMessage?.role === 'assistant');

    // ==========================================
    // Test 7: Metabolic Data
    // ==========================================
    printHeader('Test 7: Metabolic Impact Data');

    if (updatedSession.tml?.metadata) {
      const meta = updatedSession.tml.metadata;
      printLabel('Visual Heat', `${meta.visualHeat.toFixed(2)}`,
        meta.visualHeat > 50 ? colors.yellow : colors.green);
      printLabel('Pixel Density', `${meta.pixelDensity.toFixed(2)}`,
        meta.pixelDensity > 0.8 ? colors.yellow : colors.green);

      // Check for context audit in debug mode
      if (updatedSession.context?.lastContextAudit) {
        printStatus('Context Audit Data', true);
        const audit = updatedSession.context.lastContextAudit;
        printLabel('  Input Tokens', String(audit.inputTokens));
        printLabel('  Output Tokens', String(audit.outputTokens));
      }
    } else {
      printStatus('Metabolic Data Available', false);
    }

    // ==========================================
    // Summary
    // ==========================================
    printHeader('Test Summary');

    const allTests = [
      agent !== undefined,
      session !== undefined && session.id !== undefined,
      output !== undefined && output.success,
      output?.actions.length > 0,
      output?.tmlState !== undefined,
      updatedSession.turnCount === 1,
      updatedSession.history.length >= 2,
    ];

    const passedTests = allTests.filter(Boolean).length;
    const totalTests = allTests.length;

    printStatus(`Tests Passed`, passedTests === totalTests, `${passedTests}/${totalTests}`);

    if (passedTests === totalTests) {
      console.log('');
      console.log(`${colors.green}${colors.bright}  ✓ All integration tests passed!${colors.reset}`);
      console.log(`${colors.green}  The TML Agent API integration is working correctly.${colors.reset}`);
    } else {
      console.log('');
      console.log(`${colors.yellow}${colors.bright}  ⚠ Some tests failed.${colors.reset}`);
      console.log(`${colors.yellow}  Review the output above for details.${colors.reset}`);
    }

    process.exit(passedTests === totalTests ? 0 : 1);

  } catch (error) {
    console.error('');
    console.error(`${colors.red}${colors.bright}✗ Test Failed with Error:${colors.reset}`);
    console.error(`${colors.red}${error instanceof Error ? error.message : String(error)}${colors.reset}`);

    if (error instanceof Error && error.stack) {
      console.error('');
      console.error(`${colors.gray}${error.stack}${colors.reset}`);
    }

    process.exit(1);
  }
}

// Run the main function
main();
