import { SEMANTIC_TOKENS } from '@/schemas/constants';

export type SemanticIssueKind =
  | 'invalid_attr'
  | 'invalid_token'
  | 'unsupported_tag'
  | 'malformed_attr';

export interface SemanticIssue {
  kind: SemanticIssueKind;
  detail: string;
  path?: string;
}

export interface SemanticRepair {
  action: string;
  from?: string;
  to?: string;
}

export interface SemanticFilterResult {
  normalizedUI: string;
  issues: SemanticIssue[];
  repairs: SemanticRepair[];
  changed: boolean;
}

const VALID_TOKENS = {
  w: new Set(Object.values(SEMANTIC_TOKENS.WIDTH)),
  h: new Set(Object.values(SEMANTIC_TOKENS.HEIGHT)),
  dir: new Set(Object.values(SEMANTIC_TOKENS.DIR)),
  align: new Set(Object.values(SEMANTIC_TOKENS.ALIGN)),
  gap: new Set(Object.values(SEMANTIC_TOKENS.GAP)),
  p: new Set(Object.values(SEMANTIC_TOKENS.PADDING)),
  c: new Set(Object.values(SEMANTIC_TOKENS.COLOR)),
  border: new Set(['single', 'double', 'round', 'none']),
} as const;

const DEFAULT_TOKEN: Record<'w' | 'h' | 'dir' | 'align' | 'gap' | 'p' | 'c' | 'border', string> = {
  w: 'w-f',
  h: 'h-h',
  dir: 'dir-c',
  align: 'align-s',
  gap: 'gap-1',
  p: 'p-1',
  c: 'c-1',
  border: 'single',
};

const ATTR_ALIAS_MAP: Record<string, string> = {
  width: 'w',
  height: 'h',
  padding: 'p',
  color: 'c',
};

function normalizeAttributeName(key: string): { key: string; repaired?: SemanticRepair; issue?: SemanticIssue } {
  if (key in ATTR_ALIAS_MAP) {
    const mapped = ATTR_ALIAS_MAP[key];
    return {
      key: mapped,
      repaired: { action: 'normalize_attr_alias', from: key, to: mapped },
      issue: { kind: 'invalid_attr', detail: `${key}->${mapped}` },
    };
  }

  if ((key === 'align-s' || key === 'align-c' || key === 'align-e')) {
    return {
      key: 'align',
      repaired: { action: 'normalize_attr_key', from: key, to: 'align' },
      issue: { kind: 'invalid_attr', detail: `${key}->align` },
    };
  }

  return { key };
}

function normalizeToken(key: string, value: string): { value: string; repair?: SemanticRepair; issue?: SemanticIssue } {
  if (!(key in VALID_TOKENS)) {
    return { value };
  }

  const valid = VALID_TOKENS[key as keyof typeof VALID_TOKENS] as Set<string>;
  if (valid.has(value)) {
    return { value };
  }

  const replacement = DEFAULT_TOKEN[key as keyof typeof DEFAULT_TOKEN];
  return {
    value: replacement,
    repair: { action: 'normalize_token', from: value, to: replacement },
    issue: { kind: 'invalid_token', detail: `${key}:${value}` },
  };
}

function normalizeTag(
  full: string,
  tagName: string,
  rawAttrs: string,
  selfClosing: string,
  issues: SemanticIssue[],
  repairs: SemanticRepair[]
): string {
  const attrRegex = /([A-Za-z][\w-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
  const attrs: Array<{ key: string; value: string }> = [];
  let match: RegExpExecArray | null;
  const consumedSegments: string[] = [];

  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    consumedSegments.push(match[0]);
    let key = match[1];
    const value = match[3] ?? match[4] ?? '';

    const normalizedAttr = normalizeAttributeName(key);
    key = normalizedAttr.key;
    if (normalizedAttr.issue) {
      issues.push({ ...normalizedAttr.issue, path: tagName });
    }
    if (normalizedAttr.repaired) {
      repairs.push(normalizedAttr.repaired);
    }

    const normalizedToken = normalizeToken(key, value);
    if (normalizedToken.issue) {
      issues.push({ ...normalizedToken.issue, path: tagName });
    }
    if (normalizedToken.repair) {
      repairs.push(normalizedToken.repair);
    }

    attrs.push({ key, value: normalizedToken.value });
  }

  const residue = consumedSegments.reduce((acc, seg) => acc.replace(seg, ' '), rawAttrs).trim();
  if (residue.length > 0) {
    issues.push({ kind: 'malformed_attr', detail: residue.slice(0, 60), path: tagName });
  }

  if (attrs.length === 0) {
    return selfClosing ? `<${tagName} ${selfClosing}>` : `<${tagName}>`;
  }

  const attrText = attrs.map((a) => `${a.key}="${a.value}"`).join(' ');
  if (selfClosing) {
    return `<${tagName} ${attrText} ${selfClosing}>`;
  }
  return `<${tagName} ${attrText}>`;
}

export function normalizeSemanticUI(ui: string): SemanticFilterResult {
  const issues: SemanticIssue[] = [];
  const repairs: SemanticRepair[] = [];
  const input = typeof ui === 'string' ? ui : '';

  const normalized = input.replace(/<([A-Za-z][A-Za-z0-9]*)([^<>]*?)(\/?)>/g, (full, tagName, rawAttrs, selfClosing) => {
    if (full.startsWith('</')) return full;
    return normalizeTag(full, tagName, rawAttrs ?? '', selfClosing ?? '', issues, repairs);
  });

  return {
    normalizedUI: normalized,
    issues,
    repairs,
    changed: normalized !== input || repairs.length > 0 || issues.length > 0,
  };
}

export function classifySemanticIssue(issue: SemanticIssue): string {
  const path = issue.path ?? 'root';
  const detailKey = issue.detail.split('->')[0].split(':')[0];
  return `${issue.kind}:${path}:${detailKey}`;
}

export function rewriteAssistantFrameUI(content: string, normalizedUI: string): string {
  try {
    const parsed = JSON.parse(content) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      parsed.ui = normalizedUI;
      return JSON.stringify(parsed);
    }
    return content;
  } catch {
    return content;
  }
}

