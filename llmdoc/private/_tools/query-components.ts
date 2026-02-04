#!/usr/bin/env tsx
/**
 * 组件查询工具
 *
 * 用法:
 *   query-components.ts --list              # 列出所有组件
 *   query-components.ts --search dialog     # 搜索组件
 *   query-components.ts --pseudo Button     # 生成伪代码
 *   query-components.ts --deps Button       # 查看组件依赖
 */

import * as fs from 'fs';
import * as path from 'path';
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import * as t from '@babel/types';

interface ComponentInfo {
  name: string;
  path: string;
  type: 'ui' | 'ai-element' | 'shared';
  exports: string[];
  deps: string[];
  props?: string[];
  size: number;
}

const PROJECT_ROOT = path.resolve(__dirname, '../..');
const UI_DIR = path.join(PROJECT_ROOT, 'src/components/ui');
const AI_ELEMENTS_DIR = path.join(PROJECT_ROOT, 'src/components/ai-elements');
const SHARED_DIR = path.join(PROJECT_ROOT, 'src/components');

function findComponents(): ComponentInfo[] {
  const components: ComponentInfo[] = [];

  // Scan UI components
  if (fs.existsSync(UI_DIR)) {
    const uiFiles = fs.readdirSync(UI_DIR).filter(f => f.endsWith('.tsx'));
    for (const file of uiFiles) {
      const filePath = path.join(UI_DIR, file);
      const info = analyzeComponent(filePath, 'ui');
      if (info) components.push(info);
    }
  }

  // Scan AI elements
  if (fs.existsSync(AI_ELEMENTS_DIR)) {
    const aiFiles = fs.readdirSync(AI_ELEMENTS_DIR).filter(f => f.endsWith('.tsx'));
    for (const file of aiFiles) {
      const filePath = path.join(AI_ELEMENTS_DIR, file);
      const info = analyzeComponent(filePath, 'ai-element');
      if (info) components.push(info);
    }
  }

  // Scan shared components (top-level only, excluding ui and ai-elements)
  if (fs.existsSync(SHARED_DIR)) {
    const sharedFiles = fs.readdirSync(SHARED_DIR).filter(f => f.endsWith('.tsx'));
    for (const file of sharedFiles) {
      const filePath = path.join(SHARED_DIR, file);
      const info = analyzeComponent(filePath, 'shared');
      if (info) components.push(info);
    }
  }

  return components;
}

function analyzeComponent(filePath: string, type: ComponentInfo['type']): ComponentInfo | null {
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
      // Find exports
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
        const { declaration } = nodePath.node;
        if (t.isFunctionDeclaration(declaration) && declaration.id) {
          exports.push(`default (${declaration.id.name})`);
        } else if (t.isIdentifier(declaration)) {
          exports.push(`default (${declaration.name})`);
        } else {
          exports.push('default');
        }
      },

      // Find imports (dependencies)
      ImportDeclaration(nodePath) {
        const source = nodePath.node.source.value;
        if (source.startsWith('@/') || source.startsWith('./') || source.startsWith('../')) {
          deps.push(source);
        }
      },

      // Find Props interfaces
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

      // Find type aliases for Props
      TSTypeAliasDeclaration(nodePath) {
        const { id } = nodePath.node;
        if (id.name.includes('Props')) {
          props.push(`(see type: ${id.name})`);
        }
      },
    });

    const name = path.basename(filePath, '.tsx');

    return {
      name,
      path: path.relative(PROJECT_ROOT, filePath),
      type,
      exports,
      deps,
      props: props.length > 0 ? props : undefined,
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
  if (t.isTSUnknownKeyword(type)) return 'unknown';
  if (t.isTSVoidKeyword(type)) return 'void';
  if (t.isTSNullKeyword(type)) return 'null';
  if (t.isTSUndefinedKeyword(type)) return 'undefined';
  if (t.isTSTypeReference(type) && t.isIdentifier(type.typeName)) {
    return type.typeName.name;
  }
  if (t.isTSUnionType(type)) {
    return type.types.map((t) => getTypeString({ typeAnnotation: t } as any)).join(' | ');
  }
  if (t.isTSArrayType(type)) {
    return `${getTypeString({ typeAnnotation: type.elementType } as any)}[]`;
  }
  if (t.isTSTypeLiteral(type)) {
    return '{ ... }';
  }

  return 'any';
}

function formatComponentList(components: ComponentInfo[]): string {
  const grouped = {
    ui: components.filter((c) => c.type === 'ui'),
    'ai-element': components.filter((c) => c.type === 'ai-element'),
    shared: components.filter((c) => c.type === 'shared'),
  };

  let output = '';

  for (const [type, items] of Object.entries(grouped)) {
    if (items.length === 0) continue;

    output += `\n## ${type === 'ui' ? 'UI Primitives' : type === 'ai-element' ? 'AI Elements' : 'Shared Components'} (${items.length})\n\n`;
    output += '| Component | Exports | Size |\n';
    output += '|-----------|---------|------|\n';

    for (const c of items.sort((a, b) => a.name.localeCompare(b.name))) {
      const exports = c.exports.slice(0, 3).join(', ');
      const more = c.exports.length > 3 ? ` +${c.exports.length - 3}` : '';
      const size = (c.size / 1024).toFixed(1);
      output += `| ${c.name} | ${exports}${more} | ${size}KB |\n`;
    }
  }

  return output;
}

function searchComponents(components: ComponentInfo[], query: string): ComponentInfo[] {
  const lowerQuery = query.toLowerCase();
  return components.filter(
    (c) =>
      c.name.toLowerCase().includes(lowerQuery) ||
      c.exports.some((e) => e.toLowerCase().includes(lowerQuery))
  );
}

function formatComponentDetail(component: ComponentInfo): string {
  let output = `# ${component.name}\n\n`;
  output += `- **Type**: ${component.type}\n`;
  output += `- **Path**: \`${component.path}\`\n`;
  output += `- **Size**: ${(component.size / 1024).toFixed(1)}KB\n\n`;

  output += `## Exports\n\n`;
  for (const exp of component.exports) {
    output += `- \`${exp}\`\n`;
  }

  if (component.props && component.props.length > 0) {
    output += `\n## Props\n\n`;
    for (const prop of component.props.slice(0, 20)) {
      output += `- \`${prop}\`\n`;
    }
    if (component.props.length > 20) {
      output += `- ... and ${component.props.length - 20} more\n`;
    }
  }

  if (component.deps.length > 0) {
    output += `\n## Dependencies\n\n`;
    for (const dep of component.deps.slice(0, 10)) {
      output += `- \`${dep}\`\n`;
    }
    if (component.deps.length > 10) {
      output += `- ... and ${component.deps.length - 10} more\n`;
    }
  }

  output += `\n## Usage\n\n`;
  output += '```tsx\n';
  const mainExport = component.exports.find((e) => !e.includes('Props') && !e.includes('Variants')) || component.exports[0];
  const importPath = component.path.replace(/\\/g, '/').replace(/\.tsx$/, '');
  // Remove leading src/ if present since @/ already maps to src/
  const cleanPath = importPath.replace(/^src\//, '');
  output += `import { ${mainExport} } from "@/${cleanPath}";\n`;
  output += '```\n';

  return output;
}

function formatDependencyTree(component: ComponentInfo, allComponents: ComponentInfo[]): string {
  let output = `# Dependency Tree: ${component.name}\n\n`;

  // Build a map of import path -> component name for quick lookup
  const pathToComponent = new Map<string, string>();
  for (const c of allComponents) {
    const importPath = `@/${c.path.replace(/\\/g, '/').replace(/\.tsx$/, '')}`;
    pathToComponent.set(importPath, c.name);
    pathToComponent.set(`@/components/${c.type}/${c.name}`, c.name);
  }

  // Categorize dependencies
  const internalDeps: string[] = [];
  const externalDeps: string[] = [];
  const unknownDeps: string[] = [];

  for (const dep of component.deps) {
    if (dep.startsWith('@/')) {
      // Check if it's another component in our codebase
      const depName = pathToComponent.get(dep);
      if (depName && depName !== component.name) {
        internalDeps.push(depName);
      } else {
        // Internal path but not a component (e.g., @/lib/utils)
        unknownDeps.push(dep);
      }
    } else if (!dep.startsWith('.')) {
      // External npm package
      externalDeps.push(dep);
    }
  }

  // Build tree
  output += `${component.name}\n`;

  const allDeps = [...internalDeps, ...unknownDeps, ...externalDeps];

  for (let i = 0; i < allDeps.length; i++) {
    const dep = allDeps[i];
    const isLast = i === allDeps.length - 1;
    const prefix = isLast ? '└── ' : '├── ';

    if (internalDeps.includes(dep)) {
      output += `${prefix}${dep} (internal)\n`;
    } else if (unknownDeps.includes(dep)) {
      output += `${prefix}${dep}\n`;
    } else {
      output += `${prefix}${dep} (npm)\n`;
    }
  }

  if (allDeps.length === 0) {
    output += '└── (no dependencies)\n';
  }

  // Show dependents (components that depend on this one)
  const dependents = allComponents.filter(c =>
    c.name !== component.name &&
    c.deps.some(d => d.includes(component.name) || d.includes(component.path.replace(/\\/g, '/').replace(/\.tsx$/, '')))
  );

  if (dependents.length > 0) {
    output += `\n## Used by (${dependents.length})\n\n`;
    for (const dep of dependents.slice(0, 10)) {
      output += `- ${dep.name} (${dep.type})\n`;
    }
    if (dependents.length > 10) {
      output += `- ... and ${dependents.length - 10} more\n`;
    }
  }

  return output;
}

// CLI
function main() {
  const args = process.argv.slice(2);
  const components = findComponents();

  if (args.length === 0 || args[0] === '--list' || args[0] === '-l') {
    console.log(`# Components Index (${components.length} total)\n`);
    console.log(formatComponentList(components));
    return;
  }

  if (args[0] === '--search' || args[0] === '-s') {
    const query = args[1];
    if (!query) {
      console.error('Usage: query-components.ts --search <query>');
      process.exit(1);
    }
    const results = searchComponents(components, query);
    console.log(`# Search Results for "${query}" (${results.length} found)\n`);
    console.log(formatComponentList(results));
    return;
  }

  if (args[0] === '--info' || args[0] === '-i') {
    const name = args[1];
    if (!name) {
      console.error('Usage: query-components.ts --info <component-name>');
      process.exit(1);
    }
    const component = components.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (!component) {
      console.error(`Component "${name}" not found.`);
      process.exit(1);
    }
    console.log(formatComponentDetail(component));
    return;
  }

  if (args[0] === '--tree' || args[0] === '-t') {
    const name = args[1];
    if (!name) {
      console.error('Usage: query-components.ts --tree <component-name>');
      process.exit(1);
    }
    const component = components.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (!component) {
      console.error(`Component "${name}" not found.`);
      process.exit(1);
    }
    console.log(formatDependencyTree(component, components));
    return;
  }

  if (args[0] === '--help' || args[0] === '-h') {
    console.log(`
Component Query Tool

Usage:
  query-components.ts [options]

Options:
  --list, -l              List all components (default)
  --search, -s <query>    Search components by name
  --info, -i <name>       Show detailed info for a component
  --tree, -t <name>       Show dependency tree for a component
  --help, -h              Show this help message

Examples:
  query-components.ts --list
  query-components.ts --search dialog
  query-components.ts --info Button
`);
    return;
  }

  console.error(`Unknown option: ${args[0]}`);
  console.error('Use --help for usage information.');
  process.exit(1);
}

main();
