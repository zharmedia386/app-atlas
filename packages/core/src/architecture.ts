import type { FileGraph } from './file-deps.js';

// ---- Types ------------------------------------------------------------------

export interface ArchConfig {
  layers: Record<string, string[]>;
  rules: ArchRule[];
}

export interface ArchRule {
  from: string;
  allow?: string[];
  forbid?: string[];
  message?: string;
}

export interface ArchViolation {
  from: string;
  to: string;
  fromLayer: string;
  toLayer: string;
  rule: string;
  message?: string;
}

// ---- Glob support -----------------------------------------------------------

/**
 * Converts a glob pattern to a RegExp.
 * Supports: `**` (any path segment including `/`), `*` (any chars except `/`),
 * `?` (any single char except `/`), literal `.` and `/`.
 */
export function globToRegExp(glob: string): RegExp {
  let src = '';
  let i = 0;
  while (i < glob.length) {
    const ch = glob[i];
    if (ch === '*' && glob[i + 1] === '*') {
      // `**` — matches any sequence including path separators
      src += '.*';
      i += 2;
      // Skip an optional trailing slash after **
      if (glob[i] === '/') i++;
    } else if (ch === '*') {
      // `*` — matches any sequence except `/`
      src += '[^/]*';
      i++;
    } else if (ch === '?') {
      // `?` — matches a single char except `/`
      src += '[^/]';
      i++;
    } else if (ch === '.') {
      src += '\\.';
      i++;
    } else if (ch === '/') {
      src += '/';
      i++;
    } else {
      // Escape any other regex-special characters
      src += ch.replace(/[+^${}()|[\]\\]/g, '\\$&');
      i++;
    }
  }
  return new RegExp(`^${src}$`);
}

// ---- Layer assignment -------------------------------------------------------

/**
 * Returns the first layer name (in `Object.keys(layers)` order) whose globs
 * match the given file path, or `undefined` if no layer matches.
 */
function layerOf(filePath: string, layers: Record<string, string[]>): string | undefined {
  for (const [layerName, globs] of Object.entries(layers)) {
    for (const glob of globs) {
      if (globToRegExp(glob).test(filePath)) {
        return layerName;
      }
    }
  }
  return undefined;
}

// ---- Core function ----------------------------------------------------------

/**
 * Checks a FileGraph against an ArchConfig and returns all rule violations.
 * Violations are deduplicated and sorted deterministically (by from, then to).
 */
export function checkArchitecture(fileGraph: FileGraph, arch: ArchConfig): ArchViolation[] {
  const { layers, rules } = arch;
  const seen = new Set<string>();
  const violations: ArchViolation[] = [];

  for (const edge of fileGraph.edges) {
    const fromLayer = layerOf(edge.source, layers);
    // No layer for source → nothing to enforce
    if (fromLayer === undefined) continue;

    const toLayer = layerOf(edge.target, layers);

    for (let ruleIdx = 0; ruleIdx < rules.length; ruleIdx++) {
      const rule = rules[ruleIdx];
      if (rule.from !== fromLayer) continue;

      let violated = false;

      if (rule.allow !== undefined) {
        // Violation when toLayer is defined AND it's a different layer AND not in allow list
        if (toLayer !== undefined && toLayer !== fromLayer && !rule.allow.includes(toLayer)) {
          violated = true;
        }
      }

      if (rule.forbid !== undefined) {
        // Violation when toLayer is defined AND it's in the forbid list
        if (toLayer !== undefined && rule.forbid.includes(toLayer)) {
          violated = true;
        }
      }

      if (!violated) continue;

      const dedupKey = `${edge.source}->${edge.target}->${ruleIdx}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      const ruleDescription = rule.forbid
        ? `${fromLayer} → ${rule.forbid.join(', ')} not allowed`
        : `${fromLayer} → (not in allow: ${(rule.allow ?? []).join(', ')})`;

      violations.push({
        from: edge.source,
        to: edge.target,
        fromLayer,
        toLayer: toLayer!,
        rule: ruleDescription,
        ...(rule.message !== undefined ? { message: rule.message } : {}),
      });
    }
  }

  // Deterministic order: sort by from path, then by to path
  violations.sort((a, b) => {
    const cmp = a.from.localeCompare(b.from);
    return cmp !== 0 ? cmp : a.to.localeCompare(b.to);
  });

  return violations;
}
