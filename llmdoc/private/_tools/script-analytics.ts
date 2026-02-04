#!/usr/bin/env tsx
/**
 * 脚本使用分析工具
 *
 * 用法:
 *   script-analytics.ts --record <script-name>     # 记录一次使用
 *   script-analytics.ts --list                     # 列出所有脚本使用统计
 *   script-analytics.ts --top [n]                  # 显示前 n 个热门脚本
 *   script-analytics.ts --reset <script-name>      # 重置指定脚本计数
 *   script-analytics.ts --reset-all                # 重置所有计数
 */

import * as fs from 'fs';
import * as path from 'path';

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
const ANALYTICS_DIR = path.join(PROJECT_ROOT, 'llmdoc', '_analytics');
const ANALYTICS_FILE = path.join(ANALYTICS_DIR, 'script-usage.json');

interface ScriptUsage {
  name: string;
  count: number;
  firstUsed: string;
  lastUsed: string;
  category?: string;
}

interface AnalyticsData {
  version: string;
  generatedAt: string;
  scripts: Record<string, ScriptUsage>;
}

function ensureDir() {
  if (!fs.existsSync(ANALYTICS_DIR)) {
    fs.mkdirSync(ANALYTICS_DIR, { recursive: true });
  }
}

function loadData(): AnalyticsData {
  ensureDir();
  if (!fs.existsSync(ANALYTICS_FILE)) {
    return {
      version: '1.0.0',
      generatedAt: new Date().toISOString(),
      scripts: {}
    };
  }
  try {
    const content = fs.readFileSync(ANALYTICS_FILE, 'utf-8');
    return JSON.parse(content);
  } catch {
    return {
      version: '1.0.0',
      generatedAt: new Date().toISOString(),
      scripts: {}
    };
  }
}

function saveData(data: AnalyticsData) {
  ensureDir();
  data.generatedAt = new Date().toISOString();
  fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(data, null, 2));
}

function recordUsage(scriptName: string) {
  const data = loadData();
  const now = new Date().toISOString();

  if (!data.scripts[scriptName]) {
    data.scripts[scriptName] = {
      name: scriptName,
      count: 0,
      firstUsed: now,
      lastUsed: now,
      category: categorizeScript(scriptName)
    };
  }

  data.scripts[scriptName].count++;
  data.scripts[scriptName].lastUsed = now;

  saveData(data);
  console.log(`✓ 已记录: ${scriptName} (使用次数: ${data.scripts[scriptName].count})`);
}

function categorizeScript(name: string): string {
  if (name.includes('query-components')) return '组件查询';
  if (name.includes('query-api')) return 'API查询';
  if (name.includes('codegen')) return '代码生成';
  if (name.includes('generate-index')) return '索引维护';
  if (name.includes('submit-feedback')) return '反馈收集';
  if (name.includes('script-analytics')) return '分析工具';
  return '其他';
}

function listAll() {
  const data = loadData();
  const scripts = Object.values(data.scripts).sort((a, b) => b.count - a.count);

  if (scripts.length === 0) {
    console.log('\n暂无使用数据');
    return;
  }

  console.log('\n=== 脚本使用统计 ===\n');
  console.log(`总脚本数: ${scripts.length}`);
  console.log(`总使用次数: ${scripts.reduce((sum, s) => sum + s.count, 0)}\n`);

  console.log('| 排名 | 脚本名称 | 类别 | 使用次数 | 占比 |');
  console.log('|------|----------|------|----------|------|');

  const total = scripts.reduce((sum, s) => sum + s.count, 0);
  scripts.forEach((script, index) => {
    const percentage = ((script.count / total) * 100).toFixed(1);
    const name = script.name.length > 20 ? script.name.slice(0, 17) + '...' : script.name;
    console.log(`| ${index + 1} | ${name} | ${script.category} | ${script.count} | ${percentage}% |`);
  });

  console.log('\n--- 按类别统计 ---\n');
  const byCategory: Record<string, { count: number; scripts: string[] }> = {};
  scripts.forEach(s => {
    const cat = s.category || '其他';
    if (!byCategory[cat]) {
      byCategory[cat] = { count: 0, scripts: [] };
    }
    byCategory[cat].count += s.count;
    byCategory[cat].scripts.push(s.name);
  });

  Object.entries(byCategory)
    .sort((a, b) => b[1].count - a[1].count)
    .forEach(([category, info]) => {
      const percentage = ((info.count / total) * 100).toFixed(1);
      console.log(`${category}: ${info.count} 次 (${percentage}%) - ${info.scripts.length} 个脚本`);
    });
}

function showTop(n: number = 5) {
  const data = loadData();
  const scripts = Object.values(data.scripts)
    .sort((a, b) => b.count - a.count)
    .slice(0, n);

  if (scripts.length === 0) {
    console.log('\n暂无使用数据');
    return;
  }

  console.log(`\n=== 前 ${Math.min(n, scripts.length)} 个热门脚本 ===\n`);

  const total = Object.values(data.scripts).reduce((sum, s) => sum + s.count, 0);

  scripts.forEach((script, index) => {
    const percentage = ((script.count / total) * 100).toFixed(1);
    const bar = '█'.repeat(Math.round(parseInt(percentage) / 5));
    console.log(`${index + 1}. ${script.name}`);
    console.log(`   ${bar} ${script.count} 次 (${percentage}%)`);
    console.log(`   类别: ${script.category} | 最后使用: ${script.lastUsed.slice(0, 10)}`);
    console.log();
  });
}

function resetScript(scriptName: string) {
  const data = loadData();
  if (!data.scripts[scriptName]) {
    console.error(`脚本 "${scriptName}" 不存在`);
    process.exit(1);
  }
  delete data.scripts[scriptName];
  saveData(data);
  console.log(`✓ 已重置: ${scriptName}`);
}

function resetAll() {
  const data = loadData();
  const count = Object.keys(data.scripts).length;
  data.scripts = {};
  saveData(data);
  console.log(`✓ 已重置所有脚本数据 (${count} 个脚本)`);
}

function showTrend() {
  const data = loadData();
  const scripts = Object.values(data.scripts);

  if (scripts.length === 0) {
    console.log('\n暂无使用数据');
    return;
  }

  console.log('\n=== 使用趋势 ===\n');

  // 按最后使用时间排序
  const recentScripts = [...scripts]
    .sort((a, b) => new Date(b.lastUsed).getTime() - new Date(a.lastUsed).getTime())
    .slice(0, 10);

  console.log('最近使用的脚本:');
  recentScripts.forEach((script, index) => {
    const daysAgo = Math.floor((Date.now() - new Date(script.lastUsed).getTime()) / (1000 * 60 * 60 * 24));
    const timeStr = daysAgo === 0 ? '今天' : daysAgo === 1 ? '昨天' : `${daysAgo} 天前`;
    console.log(`  ${index + 1}. ${script.name} - ${timeStr} (${script.count} 次)`);
  });

  // 按首次使用时间排序（新脚本）
  const newScripts = [...scripts]
    .sort((a, b) => new Date(b.firstUsed).getTime() - new Date(a.firstUsed).getTime())
    .slice(0, 5);

  console.log('\n最近新增的脚本:');
  newScripts.forEach((script, index) => {
    console.log(`  ${index + 1}. ${script.name} - ${script.firstUsed.slice(0, 10)}`);
  });
}

// CLI
const args = process.argv.slice(2);

if (args.includes('--record') || args.includes('-r')) {
  const idx = args.findIndex(a => a === '--record' || a === '-r');
  const scriptName = args[idx + 1];
  if (!scriptName) {
    console.error('错误: 请指定脚本名称');
    console.error('用法: script-analytics.ts --record <script-name>');
    process.exit(1);
  }
  recordUsage(scriptName);
} else if (args.includes('--list') || args.includes('-l')) {
  listAll();
} else if (args.includes('--top') || args.includes('-t')) {
  const idx = args.findIndex(a => a === '--top' || a === '-t');
  const n = parseInt(args[idx + 1], 10) || 5;
  showTop(n);
} else if (args.includes('--trend')) {
  showTrend();
} else if (args.includes('--reset')) {
  const idx = args.findIndex(a => a === '--reset');
  const scriptName = args[idx + 1];
  if (!scriptName) {
    console.error('错误: 请指定脚本名称');
    process.exit(1);
  }
  resetScript(scriptName);
} else if (args.includes('--reset-all')) {
  resetAll();
} else {
  console.log(`
脚本使用分析工具

用法:
  script-analytics.ts --record <name>     记录脚本使用
  script-analytics.ts --list              列出所有统计
  script-analytics.ts --top [n]           显示前 n 个热门脚本 (默认 5)
  script-analytics.ts --trend             显示使用趋势
  script-analytics.ts --reset <name>      重置指定脚本
  script-analytics.ts --reset-all         重置所有数据

示例:
  npx tsx llmdoc/private/_tools/script-analytics.ts --record query-components
  npx tsx llmdoc/private/_tools/script-analytics.ts --top 10
`);
}
