#!/usr/bin/env tsx
/**
 * AIOS Diagnostic Tool
 *
 * Diagnoses and fixes common AIOS issues automatically.
 * Usage: npx tsx scripts/diagnose.ts [--fix]
 */

import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

interface DiagnosisResult {
  category: string;
  check: string;
  passed: boolean;
  message: string;
  fixable: boolean;
  fix?: () => void;
}

interface DiagnosisOptions {
  autoFix: boolean;
  verbose: boolean;
}

function parseArgs(): DiagnosisOptions {
  const args = process.argv.slice(2);
  return {
    autoFix: args.includes('--fix') || args.includes('-f'),
    verbose: args.includes('--verbose') || args.includes('-v')
  };
}

function printHeader(): void {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║           🔧 AIOS Diagnostic Tool                            ║');
  console.log('║           Detects and fixes common issues                    ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log();
}

function printCategory(name: string): void {
  console.log(`\n📁 ${name}`);
  console.log('─'.repeat(60));
}

function printResult(result: DiagnosisResult, index: number): void {
  const icon = result.passed ? '✅' : result.fixable ? '🔧' : '❌';
  const status = result.passed ? 'PASS' : result.fixable ? 'FIXABLE' : 'FAIL';

  console.log(`${icon} [${status}] ${result.check}`);

  if (!result.passed && result.message) {
    console.log(`   └─ ${result.message}`);
  }
}

function checkEnvFile(): DiagnosisResult[] {
  const results: DiagnosisResult[] = [];
  const envPath = path.join(process.cwd(), '.env.local');

  // Check if file exists
  results.push({
    category: 'Environment',
    check: '.env.local exists',
    passed: fs.existsSync(envPath),
    message: fs.existsSync(envPath) ? '' : 'Create .env.local with API keys',
    fixable: !fs.existsSync(envPath)
  });

  if (!fs.existsSync(envPath)) {
    return results;
  }

  const content = fs.readFileSync(envPath, 'utf-8');

  // Check for API keys
  const apiKeys = ['SILICONFLOW_API_KEY', 'OPENAI_API_KEY', 'NVIDIA_API_KEY'];
  const hasApiKey = apiKeys.some(key => content.includes(key));

  results.push({
    category: 'Environment',
    check: 'API key configured',
    passed: hasApiKey,
    message: hasApiKey ? '' : `Add one of: ${apiKeys.join(', ')}`,
    fixable: false
  });

  // Check for AIOS_BASE_URL
  const hasBaseUrl = content.includes('AIOS_BASE_URL');
  results.push({
    category: 'Environment',
    check: 'AIOS_BASE_URL set',
    passed: hasBaseUrl,
    message: hasBaseUrl ? '' : 'Optional: Set AIOS_BASE_URL for custom endpoints',
    fixable: false
  });

  return results;
}

function checkDirectoryStructure(): DiagnosisResult[] {
  const results: DiagnosisResult[] = [];
  const busRoot = path.join(process.cwd(), 'aios_bus');

  // Check bus root
  const busExists = fs.existsSync(busRoot);
  results.push({
    category: 'Directories',
    check: 'aios_bus directory exists',
    passed: busExists,
    message: busExists ? '' : 'Will be created on first SDK use',
    fixable: true,
    fix: () => {
      fs.mkdirSync(busRoot, { recursive: true });
    }
  });

  if (!busExists) {
    return results;
  }

  // Check subdirectories
  const requiredDirs = ['inbox', 'processing', 'outbox', 'sessions', 'logs'];
  for (const dir of requiredDirs) {
    const dirPath = path.join(busRoot, dir);
    const exists = fs.existsSync(dirPath);
    results.push({
      category: 'Directories',
      check: `${dir}/ exists`,
      passed: exists,
      message: exists ? '' : `Missing subdirectory: ${dir}`,
      fixable: true,
      fix: () => {
        fs.mkdirSync(dirPath, { recursive: true });
      }
    });
  }

  return results;
}

function checkNodeModules(): DiagnosisResult[] {
  const results: DiagnosisResult[] = [];
  const nodeModules = path.join(process.cwd(), 'node_modules');

  results.push({
    category: 'Dependencies',
    check: 'node_modules exists',
    passed: fs.existsSync(nodeModules),
    message: fs.existsSync(nodeModules) ? '' : 'Run: npm install',
    fixable: true,
    fix: () => {
      try {
        execSync('npm install', { stdio: 'inherit' });
      } catch {
        throw new Error('npm install failed');
      }
    }
  });

  if (!fs.existsSync(nodeModules)) {
    return results;
  }

  // Check for critical packages
  const criticalPackages = ['uuid', '@types/node'];
  for (const pkg of criticalPackages) {
    const pkgPath = path.join(nodeModules, pkg);
    results.push({
      category: 'Dependencies',
      check: `${pkg} installed`,
      passed: fs.existsSync(pkgPath),
      message: fs.existsSync(pkgPath) ? '' : `Missing package: ${pkg}`,
      fixable: true,
      fix: () => {
        try {
          execSync(`npm install ${pkg}`, { stdio: 'inherit' });
        } catch {
          throw new Error(`Failed to install ${pkg}`);
        }
      }
    });
  }

  // Check tsx availability via npx (not in node_modules)
  let tsxAvailable = false;
  try {
    execSync('npx tsx --version', { stdio: 'pipe' });
    tsxAvailable = true;
  } catch {
    tsxAvailable = false;
  }
  results.push({
    category: 'Dependencies',
    check: 'tsx available',
    passed: tsxAvailable,
    message: tsxAvailable ? '' : 'tsx not available via npx',
    fixable: true,
    fix: () => {
      try {
        execSync('npm install -g tsx', { stdio: 'inherit' });
      } catch {
        throw new Error('Failed to install tsx globally');
      }
    }
  });

  return results;
}

function checkDaemonStatus(): DiagnosisResult[] {
  const results: DiagnosisResult[] = [];

  // Try to detect if daemon is running (cross-platform)
  let isRunning = false;
  try {
    if (process.platform === 'win32') {
      // Windows: use tasklist
      const output = execSync('tasklist /FI "IMAGENAME eq node.exe" /FO CSV', { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] });
      isRunning = output.toLowerCase().includes('node.exe');
    } else {
      // Unix-like: use pgrep
      const output = execSync('pgrep -f "aios-enhanced-daemon" || echo "not found"', { encoding: 'utf-8' });
      isRunning = !output.includes('not found');
    }
  } catch {
    isRunning = false;
  }

  results.push({
    category: 'Daemon',
    check: 'Daemon is running',
    passed: isRunning,
    message: isRunning ? '' : 'Start with: npx tsx scripts/aios-enhanced-daemon.ts',
    fixable: false // Can't auto-start daemon from here
  });

  // Check for stuck processing files
  const processingDir = path.join(process.cwd(), 'aios_bus', 'processing');
  if (fs.existsSync(processingDir)) {
    const files = fs.readdirSync(processingDir).filter(f => f.endsWith('.mail'));
    const hasStuckFiles = files.length > 0;

    results.push({
      category: 'Daemon',
      check: 'No stuck processing files',
      passed: !hasStuckFiles,
      message: hasStuckFiles ? `${files.length} mail(s) stuck in processing` : '',
      fixable: hasStuckFiles,
      fix: () => {
        // Move stuck files back to inbox
        const inboxDir = path.join(process.cwd(), 'aios_bus', 'inbox');
        fs.mkdirSync(inboxDir, { recursive: true });

        for (const file of files) {
          const src = path.join(processingDir, file);
          const dest = path.join(inboxDir, file);
          fs.renameSync(src, dest);
        }
      }
    });
  }

  return results;
}

function checkPermissions(): DiagnosisResult[] {
  const results: DiagnosisResult[] = [];
  const busRoot = path.join(process.cwd(), 'aios_bus');

  if (!fs.existsSync(busRoot)) {
    return results;
  }

  // Try to write a test file
  const testFile = path.join(busRoot, '.write-test');
  try {
    fs.writeFileSync(testFile, 'test');
    fs.unlinkSync(testFile);
    results.push({
      category: 'Permissions',
      check: 'Can write to aios_bus',
      passed: true,
      message: '',
      fixable: false
    });
  } catch {
    results.push({
      category: 'Permissions',
      check: 'Can write to aios_bus',
      passed: false,
      message: 'Permission denied - check directory ownership',
      fixable: false
    });
  }

  return results;
}

function checkSDK(): DiagnosisResult[] {
  const results: DiagnosisResult[] = [];
  const sdkPath = path.join(process.cwd(), 'src', 'aios', 'agent-bridge', 'sdk', 'index.ts');

  results.push({
    category: 'SDK',
    check: 'SDK source exists',
    passed: fs.existsSync(sdkPath),
    message: fs.existsSync(sdkPath) ? '' : 'SDK not found at expected location',
    fixable: false
  });

  return results;
}

async function main() {
  const options = parseArgs();

  printHeader();

  if (options.autoFix) {
    console.log('🔧 Auto-fix mode enabled\n');
  }

  // Run all checks
  const allResults: DiagnosisResult[] = [
    ...checkEnvFile(),
    ...checkDirectoryStructure(),
    ...checkNodeModules(),
    ...checkDaemonStatus(),
    ...checkPermissions(),
    ...checkSDK()
  ];

  // Group by category
  const byCategory = new Map<string, DiagnosisResult[]>();
  for (const result of allResults) {
    const existing = byCategory.get(result.category) || [];
    existing.push(result);
    byCategory.set(result.category, existing);
  }

  // Print results
  let fixableCount = 0;
  let failedCount = 0;

  for (const [category, results] of byCategory) {
    printCategory(category);
    for (let i = 0; i < results.length; i++) {
      printResult(results[i], i);
      if (!results[i].passed) {
        if (results[i].fixable) fixableCount++;
        failedCount++;
      }
    }
  }

  console.log();
  console.log('═'.repeat(60));

  // Summary
  const passedCount = allResults.length - failedCount;
  console.log(`\n📊 Summary: ${passedCount}/${allResults.length} checks passed`);

  if (failedCount === 0) {
    console.log('\n✅ All checks passed! AIOS is ready to use.');
    return 0;
  }

  if (fixableCount > 0 && options.autoFix) {
    console.log(`\n🔧 Attempting to fix ${fixableCount} issues...\n`);

    let fixedCount = 0;
    for (const result of allResults) {
      if (!result.passed && result.fixable && result.fix) {
        try {
          result.fix();
          console.log(`  ✅ Fixed: ${result.check}`);
          fixedCount++;
        } catch (error) {
          console.log(`  ❌ Failed to fix: ${result.check}`);
          if (options.verbose && error instanceof Error) {
            console.log(`     ${error.message}`);
          }
        }
      }
    }

    console.log(`\nFixed ${fixedCount}/${fixableCount} issues.`);

    if (fixedCount < fixableCount) {
      console.log('\n⚠️  Some issues could not be fixed automatically.');
      console.log('   Run without --fix to see manual instructions.');
    } else {
      console.log('\n✅ All fixable issues resolved!');
      console.log('   Run diagnose again to verify.');
    }
  } else if (fixableCount > 0) {
    console.log(`\n🔧 ${fixableCount} issue(s) can be fixed automatically.`);
    console.log('   Run with --fix to attempt automatic fixes.');
  }

  if (failedCount > fixableCount) {
    console.log(`\n❌ ${failedCount - fixableCount} issue(s) require manual intervention.`);
    console.log('   See messages above for instructions.');
  }

  console.log();
  console.log('Quick fixes:');
  console.log('  1. Ensure .env.local has an API key');
  console.log('  2. Run: npm install');
  console.log('  3. Start daemon: npx tsx scripts/aios-enhanced-daemon.ts');

  return 1;
}

main().then(code => process.exit(code)).catch(error => {
  console.error('Error:', error);
  process.exit(1);
});
