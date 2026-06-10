export type NodeType = 'route' | 'controller' | 'service' | 'table';
export type EdgeType = 'routesTo' | 'dependsOn' | 'calls' | 'queries';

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
}

export interface DiscoverResult {
  nodes: GraphNode[];
  edges: GraphEdge[];
}
