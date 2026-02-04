#!/usr/bin/env tsx
/**
 * 反馈提交工具
 *
 * 用法:
 *   submit-feedback.ts --interactive      # 交互式反馈
 *   submit-feedback.ts --view             # 查看所有反馈
 *   submit-feedback.ts --stats            # 查看统计
 */

import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

function findProjectRoot(): string {
  let current = process.cwd();
  while (current !== path.dirname(current)) {
    if (fs.existsSync(path.join(current, 'src', 'components'))) {
      return current;
    }
    current = path.dirname(current);
  }
  return process.cwd();
}

const PROJECT_ROOT = findProjectRoot();
const FEEDBACK_DIR = path.join(PROJECT_ROOT, 'llmdoc', '_feedback');

interface Feedback {
  version: string;
  date: string;
  tool?: string;
  type?: 'bug' | 'feature' | 'experience';
  description?: string;
}

function ensureDir() {
  if (!fs.existsSync(FEEDBACK_DIR)) {
    fs.mkdirSync(FEEDBACK_DIR, { recursive: true });
  }
}

function generateId(): string {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

function askQuestion(rl: readline.Interface, question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer.trim()));
  });
}

async function interactiveFeedback() {
  console.log('\n=== LLMDoc 反馈 ===\n');

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const feedback: Partial<Feedback> = {
    version: '2.1',
    date: new Date().toISOString(),
  };

  try {
    console.log('使用的工具:');
    console.log('  1. query-components');
    console.log('  2. codegen-pseudo');
    console.log('  3. query-api');
    console.log('  4. 其他/不确定');
    const toolChoice = await askQuestion(rl, '选择 (1-4): ');
    const tools = ['query-components', 'codegen-pseudo', 'query-api', 'other'];
    feedback.tool = tools[parseInt(toolChoice) - 1] || 'other';

    console.log('\n反馈类型:');
    console.log('  1. Bug/问题');
    console.log('  2. 功能需求');
    console.log('  3. 体验反馈');
    const typeChoice = await askQuestion(rl, '选择 (1-3): ');
    const types: Array<'bug' | 'feature' | 'experience'> = ['bug', 'feature', 'experience'];
    feedback.type = types[parseInt(typeChoice) - 1] || 'experience';

    feedback.description = await askQuestion(rl, '\n问题/建议描述: ') || undefined;

    ensureDir();
    const filename = path.join(FEEDBACK_DIR, `feedback-${generateId()}.json`);
    fs.writeFileSync(filename, JSON.stringify(feedback as Feedback, null, 2));

    console.log(`\n✓ 反馈已保存: ${filename}`);
    console.log('感谢你的反馈！');

  } finally {
    rl.close();
  }
}

function showStats() {
  ensureDir();

  const files = fs.readdirSync(FEEDBACK_DIR).filter(f => f.endsWith('.json'));

  if (files.length === 0) {
    console.log('\n暂无反馈');
    return;
  }

  const allFeedback: Feedback[] = files.map(f => {
    const content = fs.readFileSync(path.join(FEEDBACK_DIR, f), 'utf-8');
    return JSON.parse(content);
  });

  console.log('\n=== 反馈统计 ===');
  console.log(`总反馈数: ${files.length}`);

  // By type
  const byType: Record<string, number> = {};
  allFeedback.forEach(f => {
    if (f.type) {
      byType[f.type] = (byType[f.type] || 0) + 1;
    }
  });

  if (Object.keys(byType).length > 0) {
    console.log('\n按类型:');
    Object.entries(byType).forEach(([type, count]) => {
      console.log(`  ${type}: ${count}`);
    });
  }

  // By tool
  const byTool: Record<string, number> = {};
  allFeedback.forEach(f => {
    if (f.tool) {
      byTool[f.tool] = (byTool[f.tool] || 0) + 1;
    }
  });

  if (Object.keys(byTool).length > 0) {
    console.log('\n按工具:');
    Object.entries(byTool).forEach(([tool, count]) => {
      console.log(`  ${tool}: ${count}`);
    });
  }
}

function viewFeedback() {
  ensureDir();

  const files = fs.readdirSync(FEEDBACK_DIR).filter(f => f.endsWith('.json'));

  if (files.length === 0) {
    console.log('暂无反馈');
    return;
  }

  console.log('\n=== 所有反馈 ===\n');

  files.sort().reverse().slice(0, 10).forEach(f => {
    const content = fs.readFileSync(path.join(FEEDBACK_DIR, f), 'utf-8');
    const feedback: Feedback = JSON.parse(content);

    console.log(`[${f}]`);
    console.log(`  日期: ${feedback.date.slice(0, 10)}`);
    if (feedback.tool) console.log(`  工具: ${feedback.tool}`);
    if (feedback.type) console.log(`  类型: ${feedback.type}`);
    if (feedback.description) {
      console.log(`  描述: ${feedback.description.slice(0, 60)}${feedback.description.length > 60 ? '...' : ''}`);
    }
    console.log('');
  });
}

// CLI
const args = process.argv.slice(2);

if (args.includes('--interactive') || args.includes('-i')) {
  interactiveFeedback();
} else if (args.includes('--view') || args.includes('-v')) {
  viewFeedback();
} else if (args.includes('--stats') || args.includes('-s')) {
  showStats();
} else {
  console.log(`
反馈提交工具

用法:
  submit-feedback.ts --interactive       交互式反馈
  submit-feedback.ts --view              查看所有反馈
  submit-feedback.ts --stats             查看统计

示例:
  npx tsx llmdoc/private/_tools/submit-feedback.ts --interactive
`);
}
