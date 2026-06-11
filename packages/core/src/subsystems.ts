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
const GENERIC_SEGMENTS = new Set(['api', 'v1', 'v2', 'v3', 'rest', 'graphql', 'trpc']);

/** Feature name for a route: first meaningful (non-generic, non-dynamic) path segment. */
function featureKey(route: GraphNode): string {
  const raw = typeof route.meta?.['path'] === 'string'
    ? (route.meta['path'] as string)
    : route.name.replace(/^[A-Z]+\s+/, '');
  const segs = raw
    .replace(/^\//, '')
    .split('/')
    .filter((s) => s.length > 0 && !s.startsWith(':') && !s.startsWith('[') && !s.startsWith('('));
  const seg = segs.find((s) => !GENERIC_SEGMENTS.has(s.toLowerCase())) ?? segs[0];
  return seg ? seg.toLowerCase() : 'root';
}

function buildSubsystem(
  name: string,
  nodeIds: string[],
  graph: Graph,
  byId: Map<string, GraphNode>,
  usedIds: Set<string>,
): Subsystem {
  const idSet = new Set(nodeIds);
  const counts = zeroCounts();
  for (const id of nodeIds) {
    const node = byId.get(id);
    if (node) counts[node.type] = (counts[node.type] ?? 0) + 1;
  }
  const edgeCount = graph.edges.filter((e) => idSet.has(e.source) && idSet.has(e.target)).length;

  let slugId = slugify(name);
  if (usedIds.has(slugId)) {
    let suffix = 2;
    while (usedIds.has(`${slugId}-${suffix}`)) suffix++;
    slugId = `${slugId}-${suffix}`;
  }
  usedIds.add(slugId);

  return { id: slugId, name, nodeIds, counts, nodeCount: nodeIds.length, edgeCount };
}

/**
 * Cluster nodes into subsystems.
 *
 * When the graph has routes, group by route **feature** (first meaningful path
 * segment, e.g. `/api/projects/*` → `projects`) and attach each route's
 * downstream nodes (services/tables it reaches). Shared infrastructure can thus
 * appear in more than one subsystem — which reflects reality better than a
 * single connected blob. Nodes not reachable from any route fall back to
 * connected-component grouping. With no routes at all, the whole graph is
 * grouped by connected components.
 *
 * Sorted by nodeCount desc.
 */
export function subsystems(graph: Graph): Subsystem[] {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const routes = graph.nodes.filter((n) => n.type === 'route');
  const usedIds = new Set<string>();

  if (routes.length === 0) {
    const results = connectedComponents(graph).map((comp) =>
      buildSubsystem(nameComponent(comp, graph), [...comp], graph, byId, usedIds),
    );
    results.sort((a, b) => b.nodeCount - a.nodeCount);
    return results;
  }

  // downstream adjacency (outgoing edges)
  const out = new Map<string, string[]>();
  for (const e of graph.edges) {
    if (!out.has(e.source)) out.set(e.source, []);
    out.get(e.source)!.push(e.target);
  }
  const reach = (start: string): Set<string> => {
    const seen = new Set<string>([start]);
    const queue = [start];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const next of out.get(cur) ?? []) {
        if (!seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
    return seen;
  };

  // group routes by feature, accumulate each route's downstream reach
  const groups = new Map<string, Set<string>>();
  const assigned = new Set<string>();
  for (const route of routes) {
    const key = featureKey(route);
    if (!groups.has(key)) groups.set(key, new Set());
    const bucket = groups.get(key)!;
    for (const id of reach(route.id)) { bucket.add(id); assigned.add(id); }
  }

  const results: Subsystem[] = [];
  for (const [name, idSet] of groups) {
    results.push(buildSubsystem(name, [...idSet], graph, byId, usedIds));
  }

  // leftovers (unreachable from any route) → connected components among themselves
  const leftoverIds = graph.nodes.filter((n) => !assigned.has(n.id)).map((n) => n.id);
  if (leftoverIds.length) {
    const leftoverSet = new Set(leftoverIds);
    const subGraph: Graph = {
      ...graph,
      nodes: graph.nodes.filter((n) => leftoverSet.has(n.id)),
      edges: graph.edges.filter((e) => leftoverSet.has(e.source) && leftoverSet.has(e.target)),
    };
    for (const comp of connectedComponents(subGraph)) {
      results.push(buildSubsystem(nameComponent(comp, graph), [...comp], graph, byId, usedIds));
    }
  }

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
