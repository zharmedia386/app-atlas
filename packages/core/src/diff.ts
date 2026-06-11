import type { Graph, GraphNode, GraphEdge } from './types.js';

export interface ChangedNode {
  id: string;
  before: GraphNode;
  after: GraphNode;
  changes: string[];
}

export interface BreakingChange {
  kind: 'route-removed';
  id: string;
  name: string;
  detail: string;
}

export interface DiffSummary {
  addedNodes: number;
  removedNodes: number;
  changedNodes: number;
  addedEdges: number;
  removedEdges: number;
  breaking: number;
}

export interface GraphDiff {
  addedNodes: GraphNode[];
  removedNodes: GraphNode[];
  changedNodes: ChangedNode[];
  addedEdges: GraphEdge[];
  removedEdges: GraphEdge[];
  breaking: BreakingChange[];
  summary: DiffSummary;
}

function detectNodeChanges(before: GraphNode, after: GraphNode): string[] {
  const changes: string[] = [];
  if (before.file !== after.file) changes.push('file');
  if (before.line !== after.line) changes.push('line');
  if (JSON.stringify(before.meta ?? null) !== JSON.stringify(after.meta ?? null)) changes.push('meta');
  return changes;
}

/**
 * Pure function: compare two graphs and return what changed.
 * Nodes are matched by id; edges are matched by id.
 */
export function diffGraphs(base: Graph, head: Graph): GraphDiff {
  const baseNodeMap = new Map<string, GraphNode>(base.nodes.map((n) => [n.id, n]));
  const headNodeMap = new Map<string, GraphNode>(head.nodes.map((n) => [n.id, n]));

  const addedNodes: GraphNode[] = [];
  const removedNodes: GraphNode[] = [];
  const changedNodes: ChangedNode[] = [];

  // Nodes in head but not in base → added
  for (const [id, node] of headNodeMap) {
    if (!baseNodeMap.has(id)) {
      addedNodes.push(node);
    }
  }

  // Nodes in base but not in head → removed; same id in both → check for changes
  for (const [id, beforeNode] of baseNodeMap) {
    const afterNode = headNodeMap.get(id);
    if (!afterNode) {
      removedNodes.push(beforeNode);
    } else {
      const changes = detectNodeChanges(beforeNode, afterNode);
      if (changes.length > 0) {
        changedNodes.push({ id, before: beforeNode, after: afterNode, changes });
      }
    }
  }

  // Edges
  const baseEdgeMap = new Map<string, GraphEdge>(base.edges.map((e) => [e.id, e]));
  const headEdgeMap = new Map<string, GraphEdge>(head.edges.map((e) => [e.id, e]));

  const addedEdges: GraphEdge[] = [];
  const removedEdges: GraphEdge[] = [];

  for (const [id, edge] of headEdgeMap) {
    if (!baseEdgeMap.has(id)) addedEdges.push(edge);
  }
  for (const [id, edge] of baseEdgeMap) {
    if (!headEdgeMap.has(id)) removedEdges.push(edge);
  }

  // Breaking changes: removed route nodes (path/method regressions)
  const breaking: BreakingChange[] = removedNodes
    .filter((n) => n.type === 'route')
    .map((n) => ({
      kind: 'route-removed' as const,
      id: n.id,
      name: n.name,
      detail: `Route "${n.name}" was removed (was in ${n.file ?? 'unknown file'})`,
    }));

  const summary: DiffSummary = {
    addedNodes: addedNodes.length,
    removedNodes: removedNodes.length,
    changedNodes: changedNodes.length,
    addedEdges: addedEdges.length,
    removedEdges: removedEdges.length,
    breaking: breaking.length,
  };

  return { addedNodes, removedNodes, changedNodes, addedEdges, removedEdges, breaking, summary };
}
