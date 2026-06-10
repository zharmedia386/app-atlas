import type { Graph, NodeType } from '../types.js';

// Colors per node type — picked for legibility on a light background
const NODE_COLORS: Record<NodeType, string> = {
  route:       'fill:#2dd4bf,color:#fff',
  controller:  'fill:#6366f1,color:#fff',
  service:     'fill:#f59e0b,color:#fff',
  table:       'fill:#10b981,color:#fff',
  event:       'fill:#ec4899,color:#fff',
  queue:       'fill:#f97316,color:#fff',
  worker:      'fill:#8b5cf6,color:#fff',
  guard:       'fill:#ef4444,color:#fff',
  interceptor: 'fill:#14b8a6,color:#fff',
  pipe:        'fill:#64748b,color:#fff',
  middleware:  'fill:#a78bfa,color:#fff',
};

/** Sanitize a node id to a Mermaid-safe token (alphanumeric + underscore only). */
function sanitize(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, '_');
}

/**
 * Build a stable id → safe token map, resolving collisions by appending _1, _2, …
 * to duplicates (first occurrence keeps the plain token).
 */
function buildTokenMap(ids: string[]): Map<string, string> {
  const map = new Map<string, string>();
  // token → count of ids that mapped to it so far
  const seen = new Map<string, number>();

  for (const id of ids) {
    const base = sanitize(id);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const token = count === 0 ? base : `${base}_${count}`;
    map.set(id, token);
  }

  return map;
}

/** Escape double-quotes inside a Mermaid node label. */
function escapeLabel(name: string): string {
  return name.replace(/"/g, '\\"');
}

/**
 * Convert a `Graph` to a valid Mermaid `flowchart LR` diagram string.
 *
 * Nodes are rendered as `TOKEN["name"]` and grouped by type via `classDef`/`class`
 * statements. Edges are rendered as `SRC -->|relation| TGT`. Output is deterministic
 * (preserves array order) and always ends with a trailing newline.
 */
export function toMermaid(graph: Graph): string {
  const tokenMap = buildTokenMap(graph.nodes.map((n) => n.id));
  const lines: string[] = ['flowchart LR'];

  // Node declarations
  for (const node of graph.nodes) {
    const token = tokenMap.get(node.id)!;
    lines.push(`  ${token}["${escapeLabel(node.name)}"]`);
  }

  // Edge declarations
  for (const edge of graph.edges) {
    const src = tokenMap.get(edge.source);
    const tgt = tokenMap.get(edge.target);
    // Skip edges whose endpoints aren't in the node map (should not happen in
    // a well-formed graph, but guard defensively)
    if (src == null || tgt == null) continue;
    lines.push(`  ${src} -->|${edge.relation}| ${tgt}`);
  }

  // Collect distinct node types present in this graph
  const presentTypes = [...new Set(graph.nodes.map((n) => n.type))];

  // classDef declarations
  for (const type of presentTypes) {
    lines.push(`  classDef ${type} ${NODE_COLORS[type]};`);
  }

  // class assignments
  for (const node of graph.nodes) {
    const token = tokenMap.get(node.id)!;
    lines.push(`  class ${token} ${node.type};`);
  }

  return lines.join('\n') + '\n';
}
