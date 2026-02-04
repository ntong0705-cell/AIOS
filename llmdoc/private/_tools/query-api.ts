#!/usr/bin/env tsx
/**
 * API 路由查询工具
 *
 * 用法:
 *   query-api.ts --list                      # 列出所有 API 路由
 *   query-api.ts --route /api/chat           # 查看特定路由
 *   query-api.ts --method POST               # 按方法筛选
 */

import * as fs from 'fs';
import * as path from 'path';
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import * as t from '@babel/types';

// 检测项目根目录：从当前工作目录向上查找包含 src/app/api 的目录
function findProjectRoot(): string {
  let current = process.cwd();
  while (current !== path.dirname(current)) {
    if (fs.existsSync(path.join(current, 'src', 'app', 'api'))) {
      return current;
    }
    current = path.dirname(current);
  }
  // 回退到 cwd
  return process.cwd();
}

const PROJECT_ROOT = findProjectRoot();
const API_DIR = path.join(PROJECT_ROOT, 'src/app/api');

interface ApiRoute {
  route: string;
  path: string;
  methods: string[];
  imports: string[];
  logic: string[];
  requestType?: string;
  responseType?: string;
  features: string[];
}

function findApiRoutes(): ApiRoute[] {
  if (!fs.existsSync(API_DIR)) {
    return [];
  }

  const routes: ApiRoute[] = [];
  const routeFiles = fs.readdirSync(API_DIR, { recursive: true })
    .filter((f): f is string => typeof f === 'string' && f.endsWith('route.ts'));

  for (const file of routeFiles) {
    const fullPath = path.join(API_DIR, file);
    const route = '/' + file.replace(/\\/g, '/').replace('/route.ts', '');
    const routeInfo = analyzeRoute(fullPath, route);
    if (routeInfo) {
      routes.push(routeInfo);
    }
  }

  return routes;
}

function analyzeRoute(filePath: string, route: string): ApiRoute | null {
  try {
    const code = fs.readFileSync(filePath, 'utf-8');

    const ast = parse(code, {
      sourceType: 'module',
      plugins: ['typescript'],
    });

    const methods: string[] = [];
    const imports: string[] = [];
    const logic: string[] = [];
    const features: string[] = [];
    let requestType: string | undefined;
    let responseType: string | undefined;

    traverse(ast, {
      // Find exported functions (GET, POST, PUT, DELETE, etc.)
      ExportNamedDeclaration(nodePath) {
        const { declaration } = nodePath.node;
        if (t.isFunctionDeclaration(declaration) && declaration.id) {
          const name = declaration.id.name;
          if (['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'].includes(name)) {
            methods.push(name);

            // Extract request/response types from function parameters and return type
            if (declaration.params[0]) {
              const param = declaration.params[0];
              if (t.isIdentifier(param) && param.typeAnnotation) {
                requestType = typeAnnotationToString(param.typeAnnotation);
              }
            }
            if (declaration.returnType) {
              responseType = typeAnnotationToString(declaration.returnType);
            }
          }
        }
      },

      // Find imports
      ImportDeclaration(nodePath) {
        const source = nodePath.node.source.value;
        imports.push(source);
      },

      // Detect patterns
      CallExpression(nodePath) {
        const { callee } = nodePath.node;
        if (t.isIdentifier(callee)) {
          if (callee.name === 'streamText') {
            features.push('AI streaming response');
          } else if (callee.name === 'generateText') {
            features.push('AI text generation');
          } else if (callee.name === 'req.json') {
            features.push('JSON body parsing');
          }
        }

        // Check for toTextStreamResponse
        if (t.isMemberExpression(callee) && t.isIdentifier(callee.property)) {
          if (callee.property.name === 'toTextStreamResponse') {
            responseType = 'StreamingTextResponse';
          }
        }
      },

      // Extract req.json() destructuring for request type
      VariableDeclarator(nodePath) {
        const { init, id } = nodePath.node;
        if (t.isAwaitExpression(init) &&
            t.isCallExpression(init.argument) &&
            t.isMemberExpression(init.argument.callee) &&
            t.isIdentifier(init.argument.callee.property, { name: 'json' })) {

          if (t.isObjectPattern(id)) {
            const fields: string[] = [];
            id.properties.forEach((prop) => {
              if (t.isObjectProperty(prop) && t.isIdentifier(prop.key)) {
                fields.push(prop.key.name);
              }
            });
            if (fields.length > 0) {
              requestType = `{ ${fields.join(', ')} }`;
            }
          }
        }
      },
    });

    return {
      route,
      path: path.relative(PROJECT_ROOT, filePath),
      methods: methods.length > 0 ? methods : ['GET'],
      imports: [...new Set(imports)].filter((i) => i.startsWith('@/') || i.startsWith('ai') || i.includes('sdk')),
      logic: [...new Set(logic)],
      features: [...new Set(features)],
      requestType,
      responseType,
    };
  } catch (e) {
    console.error(`Error analyzing ${filePath}:`, e);
    return null;
  }
}

function formatRouteList(routes: ApiRoute[]): string {
  let output = `# API Routes (${routes.length} total)\n\n`;
  output += '| Route | Methods | File |\n';
  output += '|-------|---------|------|\n';

  for (const route of routes.sort((a, b) => a.route.localeCompare(b.route))) {
    const methods = route.methods.join(', ');
    output += `| \`${route.route}\` | ${methods} | \`${route.path}\` |\n`;
  }

  return output;
}

function formatRouteDetail(route: ApiRoute): string {
  let output = `# ${route.route}\n\n`;
  output += `- **File**: \`${route.path}\`\n`;
  output += `- **Methods**: ${route.methods.join(', ')}\n\n`;

  if (route.requestType || route.responseType) {
    output += `## Types\n\n`;
    if (route.requestType) {
      output += `**Request**: \`${route.requestType}\`\n\n`;
    }
    if (route.responseType) {
      output += `**Response**: \`${route.responseType}\`\n\n`;
    }
  }

  if (route.features.length > 0) {
    output += `## Features\n\n`;
    for (const item of route.features) {
      output += `- ${item}\n`;
    }
    output += '\n';
  }

  if (route.imports.length > 0) {
    output += `## Key Imports\n\n`;
    output += '```typescript\n';
    for (const imp of route.imports) {
      output += `import { ... } from "${imp}";\n`;
    }
    output += '```\n';
  }

  return output;
}

function typeAnnotationToString(typeAnnotation: t.TSTypeAnnotation | null | undefined): string {
  if (!typeAnnotation) return 'any';

  const type = typeAnnotation.typeAnnotation;

  if (t.isTSStringKeyword(type)) return 'string';
  if (t.isTSNumberKeyword(type)) return 'number';
  if (t.isTSBooleanKeyword(type)) return 'boolean';
  if (t.isTSAnyKeyword(type)) return 'any';
  if (t.isTSVoidKeyword(type)) return 'void';
  if (t.isTSNullKeyword(type)) return 'null';
  if (t.isTSUndefinedKeyword(type)) return 'undefined';

  if (t.isTSTypeReference(type)) {
    if (t.isIdentifier(type.typeName)) {
      return type.typeName.name;
    }
  }

  if (t.isTSTypeLiteral(type)) {
    const members = type.members
      .map((m) => {
        if (t.isTSPropertySignature(m) && t.isIdentifier(m.key)) {
          return m.key.name;
        }
        return '...';
      })
      .join(', ');
    return `{ ${members} }`;
  }

  if (t.isTSArrayType(type)) {
    return 'Array<...>';
  }

  if (t.isTSParenthesizedType(type)) {
    return typeAnnotationToString({ typeAnnotation: type.typeAnnotation });
  }

  return 'any';
}

// CLI
function main() {
  const args = process.argv.slice(2);
  const routes = findApiRoutes();

  if (args.length === 0 || args[0] === '--list' || args[0] === '-l') {
    console.log(formatRouteList(routes));
    return;
  }

  if (args[0] === '--route' || args[0] === '-r') {
    let routePath = args[1];
    if (!routePath) {
      console.error('Usage: query-api.ts --route <path>');
      process.exit(1);
    }

    // Fix Windows Git Bash path expansion issue (e.g., /api/chat -> C:/Program Files/Git/api/chat)
    // Also handles: /Git/api/chat (when Git is in Program Files)
    if (routePath.includes(':/') || routePath.includes('\\') || routePath.startsWith('/Git/') || routePath.startsWith('/Program Files/')) {
      // Extract the meaningful route part (after api/ or last meaningful segment)
      const parts = routePath.split(/[\\/]/).filter(p => p && p !== 'api');

      // Remove Windows path parts
      const cleanParts = parts.filter(p =>
        !p.includes(':') &&
        !p.includes(' ') &&
        p !== 'Program Files' &&
        p !== 'Git' &&
        p !== 'Windows' &&
        p !== 'Users'
      );

      if (cleanParts.length > 0) {
        routePath = '/' + cleanParts.join('/');
      }
    }

    const normalizedPath = routePath.startsWith('/') ? routePath : '/' + routePath;
    // Support various route formats: /api/chat, /chat, api/chat, chat
    const searchPatterns = [
      normalizedPath,
      normalizedPath.replace(/^\/api/, ''),
      '/api' + normalizedPath,
    ];

    const route = routes.find((r) => searchPatterns.includes(r.route));

    if (!route) {
      console.error(`Route "${routePath}" not found.`);
      console.error(`Available routes: ${routes.map(r => r.route).join(', ')}`);
      process.exit(1);
    }

    console.log(formatRouteDetail(route));
    return;
  }

  if (args[0] === '--method' || args[0] === '-m') {
    const method = args[1]?.toUpperCase();
    if (!method) {
      console.error('Usage: query-api.ts --method <GET|POST|PUT|DELETE>');
      process.exit(1);
    }

    const filtered = routes.filter((r) => r.methods.includes(method));
    console.log(`# Routes with ${method} method (${filtered.length})\n`);
    console.log(formatRouteList(filtered));
    return;
  }

  if (args[0] === '--help' || args[0] === '-h') {
    console.log(`
API Route Query Tool

Usage:
  query-api.ts [options]

Options:
  --list, -l              List all API routes (default)
  --route, -r <path>      Show details for a specific route
  --method, -m <method>   Filter routes by HTTP method
  --help, -h              Show this help message

Examples:
  query-api.ts --list
  query-api.ts --route /api/chat
  query-api.ts --method POST
`);
    return;
  }

  console.error(`Unknown option: ${args[0]}`);
  console.error('Use --help for usage information.');
  process.exit(1);
}

main();
