#!/usr/bin/env tsx
/**
 * 索引生成器
 *
 * 扫描代码库并生成机器可读的索引文件
 *
 * 用法:
 *   generate-index.ts              # 生成所有索引
 *   generate-index.ts --watch      # 监视模式
 *   generate-index.ts --components # 仅生成组件索引
 *   generate-index.ts --apis       # 仅生成 API 索引
 */

import * as fs from 'fs';
import * as path from 'path';
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import * as t from '@babel/types';
import { createHash } from 'crypto';

// 检测项目根目录：从当前工作目录向上查找包含 src/components 的目录
function findProjectRoot(): string {
  let current = process.cwd();
  while (current !== path.dirname(current)) {
    if (fs.existsSync(path.join(current, 'src', 'components'))) {
      return current;
    }
    current = path.dirname(current);
  }
  // 回退到 cwd
  return process.cwd();
}

const PROJECT_ROOT = findProjectRoot();
const INDEX_DIR = path.join(PROJECT_ROOT, 'llmdoc/_index');

interface ComponentIndex {
  version: string;
  generatedAt: string;
  components: {
    ui: Record<string, ComponentEntry>;
    'ai-elements': Record<string, ComponentEntry>;
    shared: Record<string, ComponentEntry>;
  };
  patterns: {
    componentSelection: {
      priority: string[];
      rules: string[];
    };
  };
}

interface ComponentEntry {
  path: string;
  exports: string[];
  deps: string[];
  props?: string[];
  pseudoHash: string;
  size: number;
}

interface ApiIndex {
  version: string;
  generatedAt: string;
  routes: Array<{
    path: string;
    file: string;
    methods: string[];
  }>;
}

function hashString(str: string): string {
  return createHash('md5').update(str).digest('hex').slice(0, 8);
}

function analyzeComponent(filePath: string): ComponentEntry | null {
  try {
    const code = fs.readFileSync(filePath, 'utf-8');
    const stats = fs.statSync(filePath);

    const ast = parse(code, {
      sourceType: 'module',
      plugins: ['typescript', 'jsx'],
    });

    const exports: string[] = [];
    const deps: string[] = [];
    const props: string[] = [];

    traverse(ast, {
      ExportNamedDeclaration(nodePath) {
        const { declaration, specifiers } = nodePath.node;

        // Handle: export function Foo() {}
        if (t.isFunctionDeclaration(declaration) && declaration.id) {
          exports.push(declaration.id.name);
        }
        // Handle: export const Foo = ...
        else if (t.isVariableDeclaration(declaration)) {
          declaration.declarations.forEach((decl) => {
            if (t.isIdentifier(decl.id)) {
              exports.push(decl.id.name);
            }
          });
        }
        // Handle: export interface Foo {}
        else if (t.isInterfaceDeclaration(declaration) && declaration.id) {
          exports.push(declaration.id.name);
        }
        // Handle: export type Foo = ...
        else if (declaration && declaration.type === 'TSTypeAliasDeclaration' && 'id' in declaration && t.isIdentifier(declaration.id)) {
          exports.push(declaration.id.name);
        }
        // Handle: export { Foo, Bar }
        else if (!declaration && specifiers) {
          specifiers.forEach((spec) => {
            if (t.isExportSpecifier(spec) && t.isIdentifier(spec.exported)) {
              exports.push(spec.exported.name);
            }
          });
        }
      },
      ExportDefaultDeclaration(nodePath) {
        exports.push('default');
      },
      ImportDeclaration(nodePath) {
        const source = nodePath.node.source.value;
        if (source.startsWith('@/') || source.startsWith('./') || source.startsWith('../')) {
          deps.push(source);
        }
      },
      TSInterfaceDeclaration(nodePath) {
        const { id, body } = nodePath.node;
        if (id.name.includes('Props')) {
          body.body.forEach((member) => {
            if (t.isTSPropertySignature(member) && t.isIdentifier(member.key)) {
              const optional = member.optional ? '?' : '';
              const typeStr = getTypeString(member.typeAnnotation);
              props.push(`${member.key.name}${optional}: ${typeStr}`);
            }
          });
        }
      },
    });

    // Generate pseudo code hash
    const pseudoContent = exports.join(',') + props.join(',');

    return {
      path: path.relative(PROJECT_ROOT, filePath),
      exports,
      deps: [...new Set(deps)],
      props: props.length > 0 ? props : undefined,
      pseudoHash: hashString(pseudoContent),
      size: stats.size,
    };
  } catch (e) {
    console.error(`Error analyzing ${filePath}:`, e);
    return null;
  }
}

function getTypeString(typeAnnotation: t.TSTypeAnnotation | null | undefined): string {
  if (!typeAnnotation) return 'any';

  const type = typeAnnotation.typeAnnotation;

  if (t.isTSStringKeyword(type)) return 'string';
  if (t.isTSNumberKeyword(type)) return 'number';
  if (t.isTSBooleanKeyword(type)) return 'boolean';
  if (t.isTSAnyKeyword(type)) return 'any';
  if (t.isTSTypeReference(type) && t.isIdentifier(type.typeName)) {
    return type.typeName.name;
  }
  if (t.isTSUnionType(type)) {
    return 'union';
  }

  return 'any';
}

function generateComponentIndex(): ComponentIndex {
  const components: ComponentIndex['components'] = {
    ui: {},
    'ai-elements': {},
    shared: {},
  };

  // Scan UI components
  const uiDir = path.join(PROJECT_ROOT, 'src/components/ui');
  if (fs.existsSync(uiDir)) {
    const files = fs.readdirSync(uiDir).filter(f => f.endsWith('.tsx'));
    for (const file of files) {
      const name = file.replace('.tsx', '');
      const info = analyzeComponent(path.join(uiDir, file));
      if (info) {
        components.ui[name] = info;
      }
    }
  }

  // Scan AI elements
  const aiDir = path.join(PROJECT_ROOT, 'src/components/ai-elements');
  if (fs.existsSync(aiDir)) {
    const files = fs.readdirSync(aiDir).filter(f => f.endsWith('.tsx'));
    for (const file of files) {
      const name = file.replace('.tsx', '');
      const info = analyzeComponent(path.join(aiDir, file));
      if (info) {
        components['ai-elements'][name] = info;
      }
    }
  }

  // Scan shared components
  const sharedDir = path.join(PROJECT_ROOT, 'src/components');
  if (fs.existsSync(sharedDir)) {
    const files = fs.readdirSync(sharedDir).filter((f) => f.endsWith('.tsx'));
    for (const file of files) {
      const name = file.replace('.tsx', '');
      const info = analyzeComponent(path.join(sharedDir, file));
      if (info) {
        components.shared[name] = info;
      }
    }
  }

  return {
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    components,
    patterns: {
      componentSelection: {
        priority: ['ui', 'ai-elements', 'assembly', 'new'],
        rules: [
          '优先使用 ui/ 基础组件',
          '其次使用 ai-elements/ AI 组件',
          '能用组装解决就不新建',
        ],
      },
    },
  };
}

function generateApiIndex(): ApiIndex {
  const routes: ApiIndex['routes'] = [];
  const apiDir = path.join(PROJECT_ROOT, 'src/app/api');

  if (fs.existsSync(apiDir)) {
    const routeFiles = fs.readdirSync(apiDir, { recursive: true })
      .filter((f): f is string => typeof f === 'string' && f.endsWith('route.ts'));

    for (const file of routeFiles) {
      const fullPath = path.join(apiDir, file);
      const routePath = '/api/' + file.replace(/\\/g, '/').replace('/route.ts', '');

      try {
        const code = fs.readFileSync(fullPath, 'utf-8');
        const ast = parse(code, {
          sourceType: 'module',
          plugins: ['typescript'],
        });

        const methods: string[] = [];

        traverse(ast, {
          ExportNamedDeclaration(nodePath) {
            const { declaration } = nodePath.node;
            if (t.isFunctionDeclaration(declaration) && declaration.id) {
              const name = declaration.id.name;
              if (['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(name)) {
                methods.push(name);
              }
            }
          },
        });

        routes.push({
          path: routePath,
          file: path.relative(PROJECT_ROOT, fullPath),
          methods: methods.length > 0 ? methods : ['GET'],
        });
      } catch (e) {
        console.error(`Error analyzing ${fullPath}:`, e);
      }
    }
  }

  return {
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    routes,
  };
}

function main() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
Index Generator

Usage:
  generate-index.ts [options]

Options:
  --components     Generate only component index
  --apis           Generate only API index
  --watch, -w      Watch mode (auto-regenerate on changes)
  --help, -h       Show this help

Examples:
  generate-index.ts              # Generate all indexes
  generate-index.ts --components # Only components
  generate-index.ts --watch      # Watch mode
`);
    return;
  }

  // Ensure index directory exists
  if (!fs.existsSync(INDEX_DIR)) {
    fs.mkdirSync(INDEX_DIR, { recursive: true });
  }

  const generateComponents = !args.includes('--apis');
  const generateApis = !args.includes('--components');

  if (generateComponents) {
    const index = generateComponentIndex();
    const outputPath = path.join(INDEX_DIR, 'components.json');
    fs.writeFileSync(outputPath, JSON.stringify(index, null, 2));
    console.log(`Generated: ${outputPath}`);
    console.log(`  - UI components: ${Object.keys(index.components.ui).length}`);
    console.log(`  - AI elements: ${Object.keys(index.components['ai-elements']).length}`);
    console.log(`  - Shared: ${Object.keys(index.components.shared).length}`);
  }

  if (generateApis) {
    const index = generateApiIndex();
    const outputPath = path.join(INDEX_DIR, 'apis.json');
    fs.writeFileSync(outputPath, JSON.stringify(index, null, 2));
    console.log(`Generated: ${outputPath}`);
    console.log(`  - API routes: ${index.routes.length}`);
  }

  console.log('\nDone!');
}

main();
