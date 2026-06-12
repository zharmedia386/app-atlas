// Keep in sync with packages/core/src/types.ts and packages/core/src/health.ts

// ---- Health report types (mirrored from core/src/health.ts) ----------------

export interface HotspotEntry {
  file: string;
  line: number;
  name: string;
  complexity: number;
}

export interface GodFileEntry {
  file: string;
  loc: number;
  functions: number;
}

export interface NPlusOneEntry {
  file: string;
  line: number;
  detail: string;
}

export interface HealthSummary {
  fileCount: number;
  functionCount: number;
  avgComplexity: number;
  maxComplexity: number;
  hotspotCount: number;
  godFileCount: number;
  orphanCount: number;
  nPlusOneCount: number;
}

export interface HealthReport {
  hotspots: HotspotEntry[];
  godFiles: GodFileEntry[];
  orphans: string[];
  nPlusOne: NPlusOneEntry[];
  summary: HealthSummary;
}

// ---- Node/edge types -------------------------------------------------------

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
  health?: HealthReport;
  files?: FileGraph;
}
export interface SourceSnippet { file: string; from: number; snippet: string; }

// ---- File-dependency graph types (mirrored from core/src/file-deps.ts) ------

export interface FileNode {
  id: string;
  path: string;
  loc: number;
  imports: number;
  exports: number;
}

export interface FileEdge {
  id: string;
  source: string;
  target: string;
}

export interface FileGraph {
  nodes: FileNode[];
  edges: FileEdge[];
  cycles: string[][];
}
