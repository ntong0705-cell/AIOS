#!/usr/bin/env tsx
/**
 * 带分析的脚本运行器
 *
 * 用法:
 *   run-with-analytics.ts <script-name> [args...]
 *
 * 示例:
 *   run-with-analytics.ts query-components --list
 *   run-with-analytics.ts codegen-pseudo --component Button
 */

import { spawn } from 'child_process';
import * as path from 'path';

const scriptName = process.argv[2];
const args = process.argv.slice(3);

if (!scriptName) {
  console.error('用法: run-with-analytics.ts <script-name> [args...]');
  process.exit(1);
}

// 记录使用
const analyticsPath = path.join(__dirname, 'script-analytics.ts');
const recordProcess = spawn('npx', ['tsx', analyticsPath, '--record', scriptName], {
  stdio: 'ignore',
  detached: true
});
recordProcess.unref();

// 运行实际脚本
const scriptPath = path.join(__dirname, `${scriptName}.ts`);
const child = spawn('npx', ['tsx', scriptPath, ...args], {
  stdio: 'inherit'
});

child.on('exit', (code) => {
  process.exit(code || 0);
});
