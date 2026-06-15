export type NodeType =
  | 'route'
  | 'controller'
  | 'service'
  | 'table'
  | 'event'
  | 'queue'
  | 'worker'
  | 'guard'
  | 'interceptor'
  | 'pipe'
  | 'middleware';
export type EdgeType =
  | 'routesTo'
  | 'dependsOn'
  | 'calls'
  | 'queries'
  | 'emits'
  | 'listensTo'
  | 'enqueues'
  | 'processes'
  | 'uses';

export interface GraphNode {
  id: string;
  type: NodeType;
  name: string;
  file?: string;
  line?: number;
  meta?: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  relation: EdgeType;
}

export interface Graph {
  version: string;
  generatedAt: string;
  root: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: Record<NodeType, number>;
  /** Sorted union of `dependencies` + `devDependencies` key names from package.json. */
  dependencies?: string[];
  health?: import('./health.js').HealthReport;
  files?: import('./file-deps.js').FileGraph;
  violations?: import('./architecture.js').ArchViolation[];
  screens?: import('./screens.js').Screen[];
}

export interface DiscoverResult {
  nodes: GraphNode[];
  edges: GraphEdge[];
}
