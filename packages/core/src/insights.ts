import type { Graph } from './types.js';
import { overview } from './query.js';
import { subsystems } from './subsystems.js';

// ---------------------------------------------------------------------------
// Layer types
// ---------------------------------------------------------------------------

export type InsightLayer =
  | 'l1-system'
  | 'l2a-features'
  | 'l2b-api'
  | 'l3-sequence'
  | 'l4-files'
  | 'l5-flow'
  | 'connections';

// ---------------------------------------------------------------------------
// StoredInsight — on-disk shape
// ---------------------------------------------------------------------------

export interface StoredInsight<T = unknown> {
  layer: InsightLayer;
  /** Schema version for forward-compat migrations. */
  version: number;
  /** Content hash of the graph at generation time. */
  graphHash: string;
  /** ISO-8601 timestamp. */
  generatedAt: string;
  data: T;
}

// ---------------------------------------------------------------------------
// graphHash — stable FNV-1a (32-bit) → base36
// ---------------------------------------------------------------------------

function fnv1a32(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    // Multiply by FNV prime 16777619 as 32-bit unsigned
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Produce a deterministic, stable content hash for a Graph.
 *
 * Strategy:
 *   - Sort node ids lexicographically.
 *   - Sort edge keys as `relation:source->target` lexicographically.
 *   - Concatenate into a single string, run FNV-1a 32-bit hash → base36.
 *
 * Any node id change, any edge addition/removal/relation change will produce
 * a different hash. The hash does NOT depend on array ordering in the original
 * graph, nor on timestamps or runtime values.
 */
export function graphHash(graph: Graph): string {
  const nodeKeys = graph.nodes.map((n) => n.id).sort();
  const edgeKeys = graph.edges
    .map((e) => `${e.relation}:${e.source}->${e.target}`)
    .sort();

  const input = nodeKeys.join('\x00') + '\x01' + edgeKeys.join('\x00');
  return fnv1a32(input).toString(36);
}

// ---------------------------------------------------------------------------
// buildLayerInputs
// ---------------------------------------------------------------------------

/**
 * Build the structured slice of graph data an agent needs to synthesize the
 * given insight layer.
 *
 * Only `l1-system` is fully implemented in this increment; all other layers
 * return a minimal `{ note }` stub.
 */
export function buildLayerInputs(graph: Graph, layer: InsightLayer): object {
  if (layer === 'l1-system') {
    return buildL1Inputs(graph);
  }
  return { note: `Layer "${layer}" is not yet supported in this increment.` };
}

function buildL1Inputs(graph: Graph): object {
  // Overview — high-level stats
  const ov = overview(graph);

  // Subsystems — stripped to what's useful for system design
  const subs = subsystems(graph).map((s) => ({
    name: s.name,
    nodeCount: s.nodeCount,
    counts: s.counts,
  }));

  // Routes — only method + path from meta
  const routes = graph.nodes
    .filter((n) => n.type === 'route')
    .map((n) => ({
      id: n.id,
      name: n.name,
      method: typeof n.meta?.['method'] === 'string' ? n.meta['method'] : undefined,
      path: typeof n.meta?.['path'] === 'string' ? n.meta['path'] : n.name,
    }));

  // Tables — just names (the agent needs to know data stores exist)
  const tables = graph.nodes
    .filter((n) => n.type === 'table')
    .map((n) => n.name);

  // Relations — count by relation type (gives a feel for coupling)
  const relations: Record<string, number> = {};
  for (const edge of graph.edges) {
    relations[edge.relation] = (relations[edge.relation] ?? 0) + 1;
  }

  return { overview: ov, subsystems: subs, routes, tables, relations };
}
