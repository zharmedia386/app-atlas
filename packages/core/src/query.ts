import type { Graph, GraphNode, NodeType, EdgeType } from './types.js';

export interface Overview {
  version: string;
  root: string;
  generatedAt: string;
  totals: Record<NodeType, number>;
  nodeCount: number;
  edgeCount: number;
}

export interface NeighborRef {
  relation: EdgeType;
  node: GraphNode;
}

export interface NodeDetailResult {
  node: GraphNode;
  outgoing: NeighborRef[];
  incoming: NeighborRef[];
}

/**
 * High-level summary of the graph: version metadata + node/edge counts by type.
 */
export function overview(graph: Graph): Overview {
  return {
    version: graph.version,
    root: graph.root,
    generatedAt: graph.generatedAt,
    totals: { ...graph.stats },
    nodeCount: graph.nodes.length,
    edgeCount: graph.edges.length,
  };
}

/**
 * Return all nodes, optionally filtered by NodeType.
 */
export function listNodes(graph: Graph, type?: NodeType): GraphNode[] {
  if (type === undefined) return graph.nodes;
  return graph.nodes.filter((n) => n.type === type);
}

/**
 * Return nodes whose name contains `query` (case-insensitive), up to `limit` results.
 */
export function findNodes(graph: Graph, query: string, limit = 25): GraphNode[] {
  const lower = query.toLowerCase();
  const matches: GraphNode[] = [];
  for (const node of graph.nodes) {
    if (node.name.toLowerCase().includes(lower)) {
      matches.push(node);
      if (matches.length >= limit) break;
    }
  }
  return matches;
}

/**
 * Resolve a node by:
 *   1. Exact id match
 *   2. Exact name match (case-insensitive)
 *   3. Name substring match (first result)
 *
 * Returns null if not found. On success, also returns resolved outgoing and
 * incoming neighbour references (edges whose source/target is the matched node).
 */
export function nodeDetail(graph: Graph, idOrName: string): NodeDetailResult | null {
  const lower = idOrName.toLowerCase();

  // Build a lookup map once
  const byId = new Map<string, GraphNode>(graph.nodes.map((n) => [n.id, n]));

  // 1. Exact id
  let node = byId.get(idOrName);

  // 2. Exact name (case-insensitive)
  if (!node) {
    node = graph.nodes.find((n) => n.name.toLowerCase() === lower);
  }

  // 3. Name substring (first match)
  if (!node) {
    node = graph.nodes.find((n) => n.name.toLowerCase().includes(lower));
  }

  if (!node) return null;

  const nodeId = node.id;

  const outgoing: NeighborRef[] = graph.edges
    .filter((e) => e.source === nodeId)
    .flatMap((e) => {
      const target = byId.get(e.target);
      return target ? [{ relation: e.relation, node: target }] : [];
    });

  const incoming: NeighborRef[] = graph.edges
    .filter((e) => e.target === nodeId)
    .flatMap((e) => {
      const source = byId.get(e.source);
      return source ? [{ relation: e.relation, node: source }] : [];
    });

  return { node, outgoing, incoming };
}
