// Keep in sync with packages/core/src/types.ts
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
  id: string; type: NodeType; name: string;
  file?: string; line?: number; meta?: Record<string, unknown>;
}
export interface GraphEdge {
  id: string; source: string; target: string; relation: EdgeType;
}
export interface Graph {
  version: string; generatedAt: string; root: string;
  nodes: GraphNode[]; edges: GraphEdge[];
  stats: Record<NodeType, number>;
}
export interface SourceSnippet { file: string; from: number; snippet: string; }
