import type { Graph, GraphNode, GraphEdge, NodeType } from './types.js';

const VERSION = '0.13.0';
const NODE_TYPES: NodeType[] = [
  'route',
  'controller',
  'service',
  'table',
  'event',
  'queue',
  'worker',
  'guard',
  'interceptor',
  'pipe',
  'middleware',
];

export interface BuildInput {
  root: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  generatedAt?: string;
}

export function buildGraph(input: BuildInput): Graph {
  const byId = new Map<string, GraphNode>();
  for (const n of input.nodes) {
    if (!byId.has(n.id)) byId.set(n.id, n);
  }
  const nodes = [...byId.values()];

  const edgeById = new Map<string, GraphEdge>();
  for (const e of input.edges) {
    if (byId.has(e.source) && byId.has(e.target) && !edgeById.has(e.id)) {
      edgeById.set(e.id, e);
    }
  }
  const edges = [...edgeById.values()];

  const stats = Object.fromEntries(NODE_TYPES.map((t) => [t, 0])) as Record<NodeType, number>;
  for (const n of nodes) stats[n.type]++;

  return {
    version: VERSION,
    generatedAt: input.generatedAt ?? new Date(0).toISOString(),
    root: input.root,
    nodes,
    edges,
    stats,
  };
}
