#!/usr/bin/env node

/**
 * AIOS CLI Entry Point
 *
 * This script provides a command-line interface for interacting with AIOS.
 * It uses the AIOSAgentSDK to send messages, wait for receipts, and manage sessions.
 *
 * Usage:
 *   npx tsx scripts/aios-cli.ts send "Hello AIOS" --wait
 *   npx tsx scripts/aios-cli.ts wait <mailId> --timeout 30000
 *   npx tsx scripts/aios-cli.ts session <sessionId> --history
 *
 * Or if installed globally:
 *   aios-cli send "Hello AIOS" --wait
 */

import { program } from '../src/aios/agent-bridge/sdk/cli';

// Parse command line arguments
program.parse();
