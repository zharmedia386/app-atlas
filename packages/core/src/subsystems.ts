import type { Graph, GraphNode, NodeType, EdgeType } from './types.js';

export interface Subsystem {
  id: string;
  name: string;
  nodeIds: string[];
  counts: Record<NodeType, number>;
  nodeCount: number;
  edgeCount: number;
}

export interface RouteTrace {
  route: GraphNode;
  steps: Array<{ from: string; relation: EdgeType; to: string }>;
  nodes: GraphNode[];
}

// ---- helpers ----------------------------------------------------------------

function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || 'unknown';
}

const ALL_NODE_TYPES: NodeType[] = [
  'route', 'controller', 'service', 'table',
  'event', 'queue', 'worker', 'guard', 'interceptor', 'pipe', 'middleware',
];

function zeroCounts(): Record<NodeType, number> {
  return Object.fromEntries(ALL_NODE_TYPES.map((t) => [t, 0])) as Record<NodeType, number>;
}

/**
 * Build connected components (union-find) over an undirected view of edges.
 * Returns an array of node-id sets, one per component.
 */
function connectedComponents(graph: Graph): Set<string>[] {
  const parent = new Map<string, string>();

  function find(x: string): string {
    let root = parent.get(x) ?? x;
    while (root !== (parent.get(root) ?? root)) {
      const grandparent = parent.get(parent.get(root) ?? root) ?? root;
      parent.set(root, grandparent);
      root = grandparent;
    }
    parent.set(x, root);
    return root;
  }

  function union(a: string, b: string): void {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  }

  // Ensure every node is in the map
  for (const node of graph.nodes) {
    find(node.id);
  }

  // Merge components via edges (undirected)
  const nodeSet = new Set(graph.nodes.map((n) => n.id));
  for (const edge of graph.edges) {
    if (nodeSet.has(edge.source) && nodeSet.has(edge.target)) {
      union(edge.source, edge.target);
    }
  }

  // Group nodes by root
  const groups = new Map<string, Set<string>>();
  for (const node of graph.nodes) {
    const root = find(node.id);
    if (!groups.has(root)) groups.set(root, new Set());
    groups.get(root)!.add(node.id);
  }

  return [...groups.values()];
}

/**
 * Name a subsystem component using the heuristic:
 * 1. If has route nodes → longest common path prefix → first meaningful segment
 * 2. Else if has a controller → controller name (stripped of "Controller")
 * 3. Else highest-degree node's name
 * 4. Else the single node's name
 */
function nameComponent(nodeIds: Set<string>, graph: Graph): string {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  const routeNodes = [...nodeIds]
    .map((id) => byId.get(id)!)
    .filter((n) => n.type === 'route');

  if (routeNodes.length > 0) {
    // Collect paths from meta.path, falling back to name
    const paths: string[] = routeNodes
      .map((n) => {
        const p = n.meta?.['path'];
        return typeof p === 'string' ? p : n.name;
      })
      .filter(Boolean);

    // Find the longest common prefix split by '/'
    const splitPaths = paths.map((p) => p.replace(/^\//, '').split('/'));

    // Find common leading segments
    const minLen = Math.min(...splitPaths.map((s) => s.length));
    const commonSegments: string[] = [];
    for (let i = 0; i < minLen; i++) {
      const seg = splitPaths[0][i];
      if (splitPaths.every((s) => s[i] === seg)) {
        commonSegments.push(seg);
      } else {
        break;
      }
    }

    // Use first non-empty meaningful segment after the common prefix
    // "api" by itself is too generic — prefer the next segment
    const segments = commonSegments.filter((s) => s.length > 0);
    const meaningfulSeg = segments.find((s) => s !== 'api' && s !== 'v1' && s !== 'v2') ?? segments[segments.length - 1];
    if (meaningfulSeg) return meaningfulSeg;

    // Fallback: first segment of first path
    const firstSeg = splitPaths[0].find((s) => s.length > 0 && s !== 'api');
    if (firstSeg) return firstSeg;
    return splitPaths[0][0] ?? 'route';
  }

  // 2. Controller node
  const controllerNode = [...nodeIds]
    .map((id) => byId.get(id)!)
    .find((n) => n.type === 'controller');
  if (controllerNode) {
    return controllerNode.name.replace(/Controller$/i, '').toLowerCase() || controllerNode.name;
  }

  // 3. Highest-degree node
  const degreeMap = new Map<string, number>();
  for (const edge of graph.edges) {
    if (nodeIds.has(edge.source)) degreeMap.set(edge.source, (degreeMap.get(edge.source) ?? 0) + 1);
    if (nodeIds.has(edge.target)) degreeMap.set(edge.target, (degreeMap.get(edge.target) ?? 0) + 1);
  }
  let maxDeg = -1;
  let maxNode: GraphNode | undefined;
  for (const [id, deg] of degreeMap) {
    if (deg > maxDeg) {
      maxDeg = deg;
      maxNode = byId.get(id);
    }
  }
  if (maxNode) return maxNode.name;

  // 4. Single node
  const first = byId.get([...nodeIds][0]!);
  return first?.name ?? 'unknown';
}

// ---- public API -------------------------------------------------------------

/**
 * Cluster all nodes into subsystems via connected components.
 * Sorted by nodeCount desc.
 */
export function subsystems(graph: Graph): Subsystem[] {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const components = connectedComponents(graph);

  // Build subsystems
  const usedIds = new Set<string>();
  const results: Subsystem[] = components.map((component) => {
    const nodeIds = [...component];
    const nodes = nodeIds.map((id) => byId.get(id)!);

    const counts = zeroCounts();
    for (const node of nodes) {
      counts[node.type] = (counts[node.type] ?? 0) + 1;
    }

    const edgeCount = graph.edges.filter(
      (e) => component.has(e.source) && component.has(e.target),
    ).length;

    const name = nameComponent(component, graph);
    let slugId = slugify(name);

    // Dedup ids by suffixing index
    if (usedIds.has(slugId)) {
      let suffix = 2;
      while (usedIds.has(`${slugId}-${suffix}`)) suffix++;
      slugId = `${slugId}-${suffix}`;
    }
    usedIds.add(slugId);

    return {
      id: slugId,
      name,
      nodeIds,
      counts,
      nodeCount: nodes.length,
      edgeCount,
    };
  });

  // Sort by nodeCount desc
  results.sort((a, b) => b.nodeCount - a.nodeCount);

  return results;
}

/**
 * BFS from a route node following outgoing edges.
 * Resolves route by: exact id → exact name → meta.path match → name substring.
 */
export function traceRoute(graph: Graph, routeIdOrPath: string): RouteTrace | null {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  // Resolve the route node
  let routeNode: GraphNode | undefined;

  // 1. Exact id
  const byIdMatch = byId.get(routeIdOrPath);
  if (byIdMatch?.type === 'route') {
    routeNode = byIdMatch;
  }

  // 2. Exact name (case-insensitive)
  if (!routeNode) {
    const lower = routeIdOrPath.toLowerCase();
    routeNode = graph.nodes.find(
      (n) => n.type === 'route' && n.name.toLowerCase() === lower,
    );
  }

  // 3. meta.path match
  if (!routeNode) {
    routeNode = graph.nodes.find(
      (n) => n.type === 'route' && n.meta?.['path'] === routeIdOrPath,
    );
  }

  // 4. Substring of name
  if (!routeNode) {
    const lower = routeIdOrPath.toLowerCase();
    routeNode = graph.nodes.find(
      (n) => n.type === 'route' && n.name.toLowerCase().includes(lower),
    );
  }

  if (!routeNode) return null;

  // BFS following outgoing edges
  const visited = new Set<string>([routeNode.id]);
  const queue: string[] = [routeNode.id];
  const steps: Array<{ from: string; relation: EdgeType; to: string }> = [];
  const reachableNodes: GraphNode[] = [routeNode];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const outgoing = graph.edges.filter((e) => e.source === currentId);
    for (const edge of outgoing) {
      if (visited.has(edge.target)) continue;
      visited.add(edge.target);

      const targetNode = byId.get(edge.target);
      if (!targetNode) continue;

      steps.push({ from: currentId, relation: edge.relation, to: edge.target });
      reachableNodes.push(targetNode);
      queue.push(edge.target);
    }
  }

  return {
    route: routeNode,
    steps,
    nodes: reachableNodes,
  };
}
