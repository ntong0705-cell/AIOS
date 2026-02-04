#!/usr/bin/env tsx
/**
 * 伪代码生成器 - v2
 *
 * 将源代码转换为 Agent 友好的伪代码表示
 * 保留：类型签名、函数名、控制流、关键逻辑
 * 移除：具体实现细节、样式类名、字符串内容
 *
 * 用法:
 *   codegen-pseudo.ts <file-path>              # 生成伪代码
 *   codegen-pseudo.ts --component Button       # 从索引查找并生成
 *   codegen-pseudo.ts --list                   # 列出可生成伪代码的文件
 */

import * as fs from 'fs';
import * as path from 'path';
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import * as t from '@babel/types';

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

interface ComponentInfo {
  name: string;
  props: Array<{ name: string; type: string; optional: boolean; description?: string }>;
  logic: string[];
  exports: string[];
}

function generatePseudo(filePath: string): string {
  const fullPath = path.isAbsolute(filePath)
    ? filePath
    : path.join(PROJECT_ROOT, filePath);

  if (!fs.existsSync(fullPath)) {
    throw new Error(`File not found: ${fullPath}`);
  }

  const code = fs.readFileSync(fullPath, 'utf-8');
  const ast = parse(code, {
    sourceType: 'module',
    plugins: ['typescript', 'jsx'],
  });

  const components: ComponentInfo[] = [];
  const interfaces: Map<string, Array<{ name: string; type: string; optional: boolean }>> = new Map();
  const typeAliases: Map<string, string> = new Map();
  const cvaVariants: Map<string, Record<string, string[]>> = new Map(); // cvaName -> { variantName: [values] }
  const allExports: string[] = [];
  const deps: string[] = [];

  // First pass: collect all types, interfaces, and cva variants
  traverse(ast, {
    TSInterfaceDeclaration(nodePath) {
      const { id, body } = nodePath.node;
      const members: Array<{ name: string; type: string; optional: boolean }> = [];

      body.body.forEach((member) => {
        if (t.isTSPropertySignature(member) && t.isIdentifier(member.key)) {
          members.push({
            name: member.key.name,
            type: typeAnnotationToString(member.typeAnnotation),
            optional: member.optional || false,
          });
        }
      });

      interfaces.set(id.name, members);
    },

    TSTypeAliasDeclaration(nodePath) {
      const { id, typeAnnotation } = nodePath.node;
      typeAliases.set(id.name, typeToString(typeAnnotation));
    },

    ImportDeclaration(nodePath) {
      const source = nodePath.node.source.value;
      if (source.startsWith('@/') || source.startsWith('.') || source.startsWith('ai')) {
        deps.push(source);
      }
    },

    // Extract cva variants: const buttonVariants = cva("...", { variants: { ... } })
    VariableDeclarator(nodePath) {
      const { id, init } = nodePath.node;
      if (!t.isIdentifier(id) || !init) return;

      // Check if it's a cva call
      if (t.isCallExpression(init) && t.isIdentifier(init.callee) && init.callee.name === 'cva') {
        const variants = extractCvaVariants(init);
        if (variants) {
          cvaVariants.set(id.name, variants);
        }
      }
    },
  });

  // Second pass: find components
  traverse(ast, {
    // Function declarations: function Button(props: ButtonProps) { ... }
    FunctionDeclaration(nodePath) {
      const { id, params } = nodePath.node;
      if (!id || !/^[A-Z]/.test(id.name)) return;

      const props = extractPropsFromParam(params[0], interfaces, typeAliases);
      const logic = extractComponentLogic(nodePath.node.body);

      components.push({
        name: id.name,
        props,
        logic,
        exports: [],
      });
    },

    // Variable declarations with arrow functions: const Button = (props) => { ... }
    VariableDeclarator(nodePath) {
      const { id, init } = nodePath.node;
      if (!t.isIdentifier(id) || !/^[A-Z]/.test(id.name)) return;

      let fn: t.ArrowFunctionExpression | t.FunctionExpression | null = null;

      // Direct arrow function: const Button = (props) => ...
      if (t.isArrowFunctionExpression(init)) {
        fn = init;
      }
      // forwardRef pattern: const Button = forwardRef((props, ref) => ...)
      else if (t.isCallExpression(init) && t.isIdentifier(init.callee) && init.callee.name === 'forwardRef') {
        const firstArg = init.arguments[0];
        if (t.isArrowFunctionExpression(firstArg) || t.isFunctionExpression(firstArg)) {
          fn = firstArg;
        }
      }

      if (!fn) return;

      const props = extractPropsFromParam(fn.params[0], interfaces, typeAliases);
      const logic = fn.body && t.isBlockStatement(fn.body) ? extractComponentLogic(fn.body) : [];

      components.push({
        name: id.name,
        props,
        logic,
        exports: [],
      });
    },

    ExportNamedDeclaration(nodePath) {
      const { declaration } = nodePath.node;
      if (t.isFunctionDeclaration(declaration) && declaration.id) {
        allExports.push(declaration.id.name);
      } else if (t.isVariableDeclaration(declaration)) {
        declaration.declarations.forEach((decl) => {
          if (t.isIdentifier(decl.id)) {
            allExports.push(decl.id.name);
          }
        });
      } else if (t.isInterfaceDeclaration(declaration) && declaration.id) {
        allExports.push(declaration.id.name);
      } else if (declaration && declaration.type === 'TSTypeAliasDeclaration' && 'id' in declaration) {
        const aliasDecl = declaration as t.TSTypeAliasDeclaration;
        if (t.isIdentifier(aliasDecl.id)) {
          allExports.push(aliasDecl.id.name);
        }
      }
    },

    ExportDefaultDeclaration(nodePath) {
      allExports.push('default');
    },
  });

  // Generate output
  return formatPseudo({
    file: path.relative(PROJECT_ROOT, fullPath),
    components,
    interfaces: Object.fromEntries(interfaces),
    typeAliases: Object.fromEntries(typeAliases),
    cvaVariants: Object.fromEntries(cvaVariants),
    exports: allExports,
    deps: [...new Set(deps)].slice(0, 10),
  });
}

// Extract cva variants from the call expression
function extractCvaVariants(callExpr: t.CallExpression): Record<string, string[]> | null {
  // cva(base, config) or cva(config)
  const configArg = callExpr.arguments.length === 2
    ? callExpr.arguments[1]
    : callExpr.arguments[0];

  if (!configArg || !t.isObjectExpression(configArg)) return null;

  const variantsProp = configArg.properties.find(
    (p): p is t.ObjectProperty => t.isObjectProperty(p) && t.isIdentifier(p.key) && p.key.name === 'variants'
  );

  if (!variantsProp || !t.isObjectExpression(variantsProp.value)) return null;

  const result: Record<string, string[]> = {};

  variantsProp.value.properties.forEach((prop) => {
    if (!t.isObjectProperty(prop) || !t.isIdentifier(prop.key)) return;

    const variantName = prop.key.name;
    if (!t.isObjectExpression(prop.value)) return;

    const values: string[] = [];
    prop.value.properties.forEach((subProp) => {
      if (t.isObjectProperty(subProp) && t.isIdentifier(subProp.key)) {
        values.push(subProp.key.name);
      }
    });

    if (values.length > 0) {
      result[variantName] = values;
    }
  });

  return Object.keys(result).length > 0 ? result : null;
}

function extractPropsFromParam(
  param: t.Node | null | undefined,
  interfaces: Map<string, Array<{ name: string; type: string; optional: boolean }>>,
  typeAliases: Map<string, string>
): Array<{ name: string; type: string; optional: boolean; description?: string }> {
  if (!param) return [];

  // Case 1: props: ButtonProps (identifier with type annotation)
  if (t.isIdentifier(param) && param.typeAnnotation) {
    const typeAnn = param.typeAnnotation;
    if (t.isTSTypeAnnotation(typeAnn)) {
      const type = typeAnn.typeAnnotation;
      // Direct interface reference: props: ButtonProps
      if (t.isTSTypeReference(type) && t.isIdentifier(type.typeName)) {
        const interfaceName = type.typeName.name;
        const members = interfaces.get(interfaceName);
        if (members) {
          return members.map(m => ({ ...m, description: `from ${interfaceName}` }));
        }
        // Check type aliases
        const alias = typeAliases.get(interfaceName);
        if (alias) {
          return [{ name: 'props', type: interfaceName, optional: false, description: alias }];
        }
      }
      // Inline type literal: props: { a: string, b: number }
      if (t.isTSTypeLiteral(type)) {
        return extractFromTypeLiteral(type);
      }
    }
  }

  // Case 2: { variant, size }: ButtonProps (destructured with type annotation)
  if (t.isObjectPattern(param) && param.typeAnnotation) {
    const typeAnn = param.typeAnnotation;
    if (t.isTSTypeAnnotation(typeAnn)) {
      const type = typeAnn.typeAnnotation;
      if (t.isTSTypeReference(type) && t.isIdentifier(type.typeName)) {
        const interfaceName = type.typeName.name;
        const members = interfaces.get(interfaceName);
        if (members) {
          return members.map(m => ({ ...m, description: `from ${interfaceName}` }));
        }
        // Check if it's a type alias
        const alias = typeAliases.get(interfaceName);
        if (alias) {
          // Extract destructured props with the alias type info
          return extractFromObjectPatternWithType(param, interfaceName);
        }
      }
      // Handle intersection types: A & B & C
      if (t.isTSIntersectionType(type)) {
        const allProps: Array<{ name: string; type: string; optional: boolean; description?: string }> = [];
        type.types.forEach((typeNode) => {
          if (t.isTSTypeReference(typeNode) && t.isIdentifier(typeNode.typeName)) {
            const name = typeNode.typeName.name;
            const members = interfaces.get(name);
            if (members) {
              allProps.push(...members.map(m => ({ ...m, description: `from ${name}` })));
            }
          }
        });
        // Also extract destructured props
        const destructured = extractFromObjectPattern(param);
        // Merge: use destructured names but add type info from intersection
        for (const prop of destructured) {
          const existing = allProps.find(p => p.name === prop.name);
          if (!existing) {
            allProps.push(prop);
          }
        }
        if (allProps.length > 0) return allProps;
      }
      if (t.isTSTypeLiteral(type)) {
        return extractFromTypeLiteral(type);
      }
    }
    // Destructured without type reference - extract from pattern with defaults
    return extractFromObjectPatternWithDefaults(param);
  }

  // Case 3: props with default value
  if (t.isAssignmentPattern(param)) {
    return extractPropsFromParam(param.left, interfaces, typeAliases);
  }

  return [];
}

function extractFromTypeLiteral(typeLiteral: t.TSTypeLiteral): Array<{ name: string; type: string; optional: boolean }> {
  const props: Array<{ name: string; type: string; optional: boolean }> = [];

  typeLiteral.members.forEach((member) => {
    if (t.isTSPropertySignature(member) && t.isIdentifier(member.key)) {
      props.push({
        name: member.key.name,
        type: typeAnnotationToString(member.typeAnnotation),
        optional: member.optional || false,
      });
    }
  });

  return props;
}

function extractFromObjectPattern(pattern: t.ObjectPattern): Array<{ name: string; type: string; optional: boolean }> {
  const props: Array<{ name: string; type: string; optional: boolean }> = [];

  pattern.properties.forEach((prop) => {
    if (t.isObjectProperty(prop) && t.isIdentifier(prop.key)) {
      props.push({
        name: prop.key.name,
        type: 'any',
        optional: false,
      });
    } else if (t.isRestElement(prop) && t.isIdentifier(prop.argument)) {
      props.push({
        name: `...${prop.argument.name}`,
        type: 'any',
        optional: false,
      });
    }
  });

  return props;
}

// Extract props from object pattern with type alias info
function extractFromObjectPatternWithType(
  pattern: t.ObjectPattern,
  typeName: string
): Array<{ name: string; type: string; optional: boolean; description?: string }> {
  const props: Array<{ name: string; type: string; optional: boolean; description?: string }> = [];

  pattern.properties.forEach((prop) => {
    if (t.isObjectProperty(prop) && t.isIdentifier(prop.key)) {
      // Check for default value
      const hasDefault = t.isAssignmentPattern(prop.value);
      const propName = prop.key.name;
      props.push({
        name: propName,
        type: hasDefault ? `typeof ${typeName}.${propName}` : typeName,
        optional: hasDefault,
        description: hasDefault ? `default: extracted` : `from ${typeName}`,
      });
    } else if (t.isRestElement(prop) && t.isIdentifier(prop.argument)) {
      props.push({
        name: `...${prop.argument.name}`,
        type: typeName,
        optional: false,
        description: `rest from ${typeName}`,
      });
    }
  });

  return props;
}

// Extract props with default values
function extractFromObjectPatternWithDefaults(
  pattern: t.ObjectPattern
): Array<{ name: string; type: string; optional: boolean; description?: string }> {
  const props: Array<{ name: string; type: string; optional: boolean; description?: string }> = [];

  pattern.properties.forEach((prop) => {
    if (t.isObjectProperty(prop) && t.isIdentifier(prop.key)) {
      let hasDefault = false;
      let defaultValue = '';

      // Check for default value in AssignmentPattern
      if (t.isAssignmentPattern(prop.value)) {
        hasDefault = true;
        const val = prop.value.right;
        if (t.isStringLiteral(val)) {
          defaultValue = `"${val.value}"`;
        } else if (t.isBooleanLiteral(val)) {
          defaultValue = val.value.toString();
        } else if (t.isNumericLiteral(val)) {
          defaultValue = val.value.toString();
        } else if (t.isIdentifier(val)) {
          defaultValue = val.name;
        }
      }

      props.push({
        name: prop.key.name,
        type: 'any',
        optional: hasDefault,
        description: hasDefault ? `default: ${defaultValue}` : undefined,
      });
    } else if (t.isRestElement(prop) && t.isIdentifier(prop.argument)) {
      props.push({
        name: `...${prop.argument.name}`,
        type: 'any',
        optional: false,
      });
    }
  });

  return props;
}

function extractComponentLogic(body: t.BlockStatement | null | undefined): string[] {
  if (!body) return [];

  const logic: string[] = [];

  function walk(node: any) {
    if (!node || typeof node !== 'object') return;

    // React hooks
    if (node.type === 'VariableDeclaration') {
      for (const decl of node.declarations || []) {
        if (decl.init?.type === 'CallExpression' && decl.init.callee?.type === 'Identifier') {
          const calleeName = decl.init.callee.name;
          if (['useState', 'useEffect', 'useCallback', 'useMemo', 'useRef', 'useContext'].includes(calleeName)) {
            const varName = decl.id?.name || decl.id?.properties?.[0]?.key?.name || 'var';
            logic.push(`${varName} = ${calleeName}(...)`);
          }
        }
      }
    }

    // Conditionals - try to extract actual condition
    if (node.type === 'IfStatement') {
      const cond = extractCondition(node.test);
      logic.push(`if (${cond}) { ... }`);
    }

    // Ternary in JSX - try to extract actual condition
    if (node.type === 'ConditionalExpression') {
      const cond = extractCondition(node.test);
      const consequent = extractValue(node.consequent);
      const alternate = extractValue(node.alternate);
      logic.push(`${cond} ? ${consequent} : ${alternate}`);
    }

    // JSX components (capitalized)
    if (node.type === 'JSXElement' && node.openingElement?.name?.type === 'JSXIdentifier') {
      const name = node.openingElement.name.name;
      if (name[0] === name[0].toUpperCase()) {
        logic.push(`<${name} />`);
      }
    }

    // Event handlers
    if (node.type === 'JSXAttribute' && node.name?.type === 'JSXIdentifier') {
      const name = node.name.name;
      if (name.startsWith('on')) {
        logic.push(`${name}={handler}`);
      }
    }

    // Recurse
    for (const key of Object.keys(node)) {
      if (key === 'type' || key === 'loc' || key === 'range') continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) walk(item);
      } else {
        walk(child);
      }
    }
  }

  for (const statement of body.body) {
    walk(statement);
  }

  return [...new Set(logic)];
}

// Extract readable condition from AST node
function extractCondition(node: any): string {
  if (!node) return 'condition';

  if (node.type === 'Identifier') {
    return node.name;
  }

  if (node.type === 'MemberExpression') {
    const obj = extractCondition(node.object);
    const prop = node.property?.name || node.property?.value || '?';
    return `${obj}.${prop}`;
  }

  if (node.type === 'BinaryExpression') {
    const left = extractCondition(node.left);
    const right = extractCondition(node.right);
    return `${left} ${node.operator} ${right}`;
  }

  if (node.type === 'UnaryExpression') {
    const arg = extractCondition(node.argument);
    return `${node.operator}${arg}`;
  }

  if (node.type === 'LogicalExpression') {
    const left = extractCondition(node.left);
    const right = extractCondition(node.right);
    return `${left} ${node.operator} ${right}`;
  }

  return 'condition';
}

// Extract readable value from AST node
function extractValue(node: any): string {
  if (!node) return '...';

  if (node.type === 'Identifier') {
    return node.name;
  }

  if (node.type === 'StringLiteral' || node.type === 'Literal') {
    return `"${node.value}"`;
  }

  if (node.type === 'MemberExpression') {
    const obj = extractCondition(node.object);
    const prop = node.property?.name || node.property?.value || '?';
    return `${obj}.${prop}`;
  }

  if (node.type === 'JSXElement') {
    const name = node.openingElement?.name?.name || 'Component';
    return `<${name} />`;
  }

  return '...';
}

function typeAnnotationToString(typeAnnotation: t.TSTypeAnnotation | null | undefined): string {
  if (!typeAnnotation) return 'any';
  return typeToString(typeAnnotation.typeAnnotation);
}

function typeToString(type: t.TSType | null): string {
  if (!type) return 'any';

  if (t.isTSStringKeyword(type)) return 'string';
  if (t.isTSNumberKeyword(type)) return 'number';
  if (t.isTSBooleanKeyword(type)) return 'boolean';
  if (t.isTSAnyKeyword(type)) return 'any';
  if (t.isTSUnknownKeyword(type)) return 'unknown';
  if (t.isTSVoidKeyword(type)) return 'void';
  if (t.isTSNullKeyword(type)) return 'null';
  if (t.isTSUndefinedKeyword(type)) return 'undefined';
  if (t.isTSSymbolKeyword(type)) return 'symbol';
  if (t.isTSBigIntKeyword(type)) return 'bigint';
  if (t.isTSNeverKeyword(type)) return 'never';
  if (t.isTSObjectKeyword(type)) return 'object';

  if (t.isTSTypeReference(type)) {
    if (t.isIdentifier(type.typeName)) {
      const name = type.typeName.name;
      if (type.typeParameters) {
        const params = type.typeParameters.params.map(typeToString).join(', ');
        return `${name}<${params}>`;
      }
      return name;
    }
    if (t.isTSQualifiedName(type.typeName)) {
      return '...';
    }
  }

  if (t.isTSUnionType(type)) {
    return type.types.map(typeToString).join(' | ');
  }

  if (t.isTSIntersectionType(type)) {
    return type.types.map(typeToString).join(' & ');
  }

  if (t.isTSArrayType(type)) {
    return `${typeToString(type.elementType)}[]`;
  }

  if (t.isTSTupleType(type)) {
    const elements = type.elementTypes.map(typeToString).join(', ');
    return `[${elements}]`;
  }

  if (t.isTSTypeLiteral(type)) {
    const members = type.members
      .map((m) => {
        if (t.isTSPropertySignature(m) && t.isIdentifier(m.key)) {
          const optional = m.optional ? '?' : '';
          const typeStr = typeAnnotationToString(m.typeAnnotation);
          return `${m.key.name}${optional}: ${typeStr}`;
        }
        return '...';
      })
      .join('; ');
    return `{ ${members} }`;
  }

  if (t.isTSFunctionType(type)) {
    return '(...) => ...';
  }

  if (t.isTSParenthesizedType(type)) {
    return typeToString(type.typeAnnotation);
  }

  if (t.isTSIndexedAccessType(type)) {
    return '...';
  }

  if (t.isTSTypeQuery(type)) {
    return 'typeof ...';
  }

  return 'any';
}

function formatPseudo(data: {
  file: string;
  components: ComponentInfo[];
  interfaces: Record<string, Array<{ name: string; type: string; optional: boolean }>>;
  typeAliases: Record<string, string>;
  cvaVariants?: Record<string, Record<string, string[]>>;
  exports: string[];
  deps: string[];
}): string {
  let output = `// Pseudo Code: ${data.file}\n`;
  output += `// Auto-generated for Agent consumption\n\n`;

  // Dependencies
  if (data.deps.length > 0) {
    output += '// Dependencies:\n';
    for (const dep of data.deps) {
      output += `//   import from "${dep}"\n`;
    }
    output += '\n';
  }

  // CVA Variants (for components using cva)
  if (data.cvaVariants && Object.keys(data.cvaVariants).length > 0) {
    output += '// Style Variants (from cva):\n\n';
    for (const [cvaName, variants] of Object.entries(data.cvaVariants)) {
      output += `const ${cvaName} = {\n`;
      for (const [variantName, values] of Object.entries(variants)) {
        const valuesStr = values.slice(0, 8).join(' | ');
        const more = values.length > 8 ? ` | ... (${values.length - 8} more)` : '';
        output += `  ${variantName}: ${valuesStr}${more}\n`;
      }
      output += '}\n\n';
    }
  }

  // Props Interfaces
  const propsInterfaces = Object.entries(data.interfaces).filter(([name]) => name.includes('Props'));
  if (propsInterfaces.length > 0) {
    output += '// Props Interfaces:\n\n';
    for (const [name, members] of propsInterfaces) {
      output += `interface ${name} {\n`;
      for (const member of members.slice(0, 15)) {
        const optional = member.optional ? '?' : '';
        output += `  ${member.name}${optional}: ${member.type}\n`;
      }
      if (members.length > 15) {
        output += `  // ... ${members.length - 15} more props\n`;
      }
      output += '}\n\n';
    }
  }

  // Components
  for (const comp of data.components) {
    output += `// Component: ${comp.name}\n\n`;

    if (comp.props.length > 0) {
      output += `Props:\n`;
      for (const prop of comp.props.slice(0, 10)) {
        const optional = prop.optional ? '?' : '';
        // Check if this prop matches a cva variant
        let typeStr = prop.type;
        for (const variants of Object.values(data.cvaVariants || {})) {
          if (variants[prop.name]) {
            const values = variants[prop.name];
            typeStr = values.slice(0, 6).join(' | ');
            if (values.length > 6) typeStr += ` | ...`;
            break;
          }
        }
        const desc = prop.description ? ` // ${prop.description}` : '';
        output += `  ${prop.name}${optional}: ${typeStr}${desc}\n`;
      }
      if (comp.props.length > 10) {
        output += `  // ... ${comp.props.length - 10} more props\n`;
      }
      output += '\n';
    }

    if (comp.logic.length > 0) {
      output += `Logic:\n`;
      for (const line of comp.logic.slice(0, 8)) {
        output += `  - ${line}\n`;
      }
      if (comp.logic.length > 8) {
        output += `  // ... ${comp.logic.length - 8} more\n`;
      }
      output += '\n';
    }

    output += `// Usage: <${comp.name} {...props} />\n\n`;
  }

  // Other exports
  const otherExports = data.exports.filter(e => !data.components.some(c => c.name === e) && !e.includes('Props'));
  if (otherExports.length > 0) {
    output += '// Other Exports:\n';
    for (const exp of otherExports.slice(0, 10)) {
      output += `export { ${exp} }\n`;
    }
    if (otherExports.length > 10) {
      output += `// ... ${otherExports.length - 10} more\n`;
    }
  }

  return output;
}

function findComponentFile(name: string): string | null {
  const searchPaths = [
    `src/components/ui/${name}.tsx`,
    `src/components/ui/${name.toLowerCase()}.tsx`,
    `src/components/ai-elements/${name}.tsx`,
    `src/components/ai-elements/${name.toLowerCase()}.tsx`,
    `src/components/${name}.tsx`,
  ];

  for (const p of searchPaths) {
    const fullPath = path.join(PROJECT_ROOT, p);
    if (fs.existsSync(fullPath)) {
      return p;
    }
  }

  return null;
}

// CLI
function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    console.log(`
Pseudo Code Generator

Usage:
  codegen-pseudo.ts <file-path>           Generate pseudo code for a file
  codegen-pseudo.ts --component <name>    Find and generate for a component
  codegen-pseudo.ts --list                List available components
  codegen-pseudo.ts --help                Show this help

Examples:
  codegen-pseudo.ts src/components/ui/button.tsx
  codegen-pseudo.ts --component Button
  codegen-pseudo.ts --component message
`);
    return;
  }

  if (args[0] === '--list' || args[0] === '-l') {
    const dirs = ['src/components/ui', 'src/components/ai-elements', 'src/components'];
    console.log('# Available Components\n');

    for (const dir of dirs) {
      const fullDir = path.join(PROJECT_ROOT, dir);
      if (!fs.existsSync(fullDir)) continue;

      const files = fs.readdirSync(fullDir).filter((f) => f.endsWith('.tsx'));
      if (files.length === 0) continue;

      console.log(`## ${dir}`);
      for (const file of files.sort()) {
        const name = file.replace('.tsx', '');
        console.log(`  - ${name}`);
      }
      console.log();
    }
    return;
  }

  if (args[0] === '--component' || args[0] === '-c') {
    const name = args[1];
    if (!name) {
      console.error('Usage: codegen-pseudo.ts --component <name>');
      process.exit(1);
    }

    const filePath = findComponentFile(name);
    if (!filePath) {
      console.error(`Component "${name}" not found.`);
      process.exit(1);
    }

    try {
      console.log(generatePseudo(filePath));
    } catch (e) {
      console.error(`Error generating pseudo code:`, e);
      process.exit(1);
    }
    return;
  }

  // Direct file path
  const filePath = args[0];
  try {
    console.log(generatePseudo(filePath));
  } catch (e) {
    console.error(`Error generating pseudo code:`, e);
    process.exit(1);
  }
}

main();
