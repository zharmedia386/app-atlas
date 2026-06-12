import { type Project } from 'ts-morph';
import { relative } from 'node:path';

// ---- Types -----------------------------------------------------------------

export interface FileNode {
  /** Relative path from root (normalized with forward slashes). Serves as unique id. */
  id: string;
  /** Same as id — the file path relative to root. */
  path: string;
  /** Last line number of the file (end-of-file line). */
  loc: number;
  /** Number of import declarations in the file. */
  imports: number;
  /** Number of exported declarations in the file. */
  exports: number;
}

export interface FileEdge {
  /** Unique edge id: `${source}->${target}` */
  id: string;
  /** Relative path of the importing file. */
  source: string;
  /** Relative path of the imported file. */
  target: string;
}

export interface FileGraph {
  nodes: FileNode[];
  edges: FileEdge[];
  /** Each inner array is a set of file ids forming a circular dependency. */
  cycles: string[][];
}

// ---- Main export -----------------------------------------------------------

/**
 * Builds a file-level import/export graph from the ts-morph Project,
 * restricted to source files inside `root`.
 *
 * Handles:
 * - Local file resolution via `getModuleSpecifierSourceFile()` (covers relative
 *   imports AND tsconfig path aliases).
 * - Deduplication of edges by id.
 * - Circular-dependency detection via Tarjan's SCC algorithm.
 * - Per-file resilience: errors in one file don't abort the entire pass.
 */
export function fileDependencies(project: Project, root: string): FileGraph {
  const normalizedRoot = root.replace(/\\/g, '/').replace(/\/$/, '');

  // Collect all in-root, non-declaration source files
  const allSourceFiles = project.getSourceFiles().filter((sf) => {
    const fp = sf.getFilePath().replace(/\\/g, '/');
    if (fp.endsWith('.d.ts')) return false;
    if (fp.includes('/node_modules/')) return false;
    // Must be inside root
    return fp.startsWith(normalizedRoot + '/') || fp === normalizedRoot;
  });

  // Map from absolute file path → relative id
  const absToId = new Map<string, string>();
  for (const sf of allSourceFiles) {
    const abs = sf.getFilePath();
    const rel = relative(root, abs).replace(/\\/g, '/');
    absToId.set(abs, rel);
  }

  const nodes: FileNode[] = [];
  const edgeMap = new Map<string, FileEdge>();

  for (const sf of allSourceFiles) {
    const abs = sf.getFilePath();
    const id = absToId.get(abs)!;

    try {
      // loc = total line count
      const loc = sf.getEndLineNumber();

      // Import declaration count
      const imports = sf.getImportDeclarations().length;

      // Export count: unique exported declaration count
      let exportsCount = 0;
      try {
        exportsCount = sf.getExportedDeclarations().size;
      } catch {
        // fallback: count ExportDeclarations + ExportAssignments
        exportsCount =
          sf.getExportDeclarations().length +
          sf.getExportAssignments().length;
      }

      nodes.push({ id, path: id, loc, imports, exports: exportsCount });

      // Build edges for local imports
      for (const importDecl of sf.getImportDeclarations()) {
        // Skip type-only imports
        if (importDecl.isTypeOnly()) continue;

        let resolvedAbs: string | undefined;
        try {
          resolvedAbs = importDecl.getModuleSpecifierSourceFile()?.getFilePath();
        } catch {
          // ignore resolution errors
        }
        if (!resolvedAbs) continue;

        const targetId = absToId.get(resolvedAbs);
        if (!targetId) continue; // not in root or is node_modules

        const edgeId = `${id}->${targetId}`;
        if (!edgeMap.has(edgeId)) {
          edgeMap.set(edgeId, { id: edgeId, source: id, target: targetId });
        }
      }
    } catch {
      // Per-file resilience: skip malformed files
    }
  }

  const edges = [...edgeMap.values()];
  const cycles = detectCycles(nodes.map((n) => n.id), edges);

  return { nodes, edges, cycles };
}

// ---- Tarjan SCC ─────────────────────────────────────────────────────────────

/**
 * Implements Tarjan's strongly-connected-components algorithm.
 * Returns SCCs with more than one node OR single-node SCCs that have a
 * self-loop (file imports itself). Results are sorted for determinism.
 */
function detectCycles(nodeIds: string[], edges: FileEdge[]): string[][] {
  // Build adjacency list
  const adj = new Map<string, string[]>();
  for (const id of nodeIds) adj.set(id, []);
  const selfLoops = new Set<string>();

  for (const edge of edges) {
    if (edge.source === edge.target) {
      selfLoops.add(edge.source);
      continue;
    }
    const neighbors = adj.get(edge.source);
    if (neighbors) neighbors.push(edge.target);
  }

  const index = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const sccs: string[][] = [];
  let counter = 0;

  function strongConnect(v: string): void {
    index.set(v, counter);
    lowlink.set(v, counter);
    counter++;
    stack.push(v);
    onStack.add(v);

    for (const w of (adj.get(v) ?? [])) {
      if (!index.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, index.get(w)!));
      }
    }

    // Root of an SCC
    if (lowlink.get(v) === index.get(v)) {
      const scc: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);

      // Only report multi-node SCCs as cycles
      if (scc.length > 1) {
        sccs.push(scc.sort());
      }
    }
  }

  for (const id of nodeIds) {
    if (!index.has(id)) strongConnect(id);
  }

  // Also report self-loops as single-file cycles
  for (const id of selfLoops) {
    sccs.push([id]);
  }

  // Sort outer array for determinism
  sccs.sort((a, b) => a[0].localeCompare(b[0]));

  return sccs;
}
