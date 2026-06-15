// Keep in sync with packages/core/src/types.ts, packages/core/src/health.ts, and packages/core/src/architecture.ts

// ---- Insights types (mirrored from core/src/insights) -----------------------

export type InsightLayer =
  | 'l1-system'
  | 'l2a-features'
  | 'l2b-api'
  | 'l3-sequence'
  | 'l4-files'
  | 'l5-flow'
  | 'connections';

export interface StoredInsight<T = unknown> {
  layer: InsightLayer;
  version: string;
  graphHash: string;
  generatedAt: string;
  data: T;
  stale: boolean;
}

export interface L1SystemEntry {
  name: string;
  description: string;
  subsystems: string[];
  entryPoints: string[];
  dataStores: string[];
}

export interface L1SystemData {
  summary: string;
  systems: L1SystemEntry[];
  notes?: string;
}

export interface InsightsResponse {
  graphHash: string;
  layers: Partial<Record<InsightLayer, StoredInsight>>;
}

// ---- Architecture compliance types (mirrored from core/src/architecture.ts) -

export interface ArchViolation {
  from: string;
  to: string;
  fromLayer: string;
  toLayer: string;
  rule: string;
  message?: string;
}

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
export interface Screen {
  path: string;
  file: string;
}

export interface Graph {
  version: string; generatedAt: string; root: string;
  nodes: GraphNode[]; edges: GraphEdge[];
  stats: Record<NodeType, number>;
  health?: HealthReport;
  files?: FileGraph;
  violations?: ArchViolation[];
  screens?: Screen[];
}
export interface SourceSnippet { file: string; from: number; snippet: string; }

export interface RouteSequence {
  route: GraphNode;
  participants: GraphNode[];
  messages: { from: string; to: string; relation: EdgeType }[];
}

// ---- L2a Feature Areas types -------------------------------------------------

export interface L2aFeature {
  name: string;
  description: string;
  subsystems: string[];
  routes: string[];
  services: string[];
  tables: string[];
  relatedFeatures: string[];
}

export interface L2aFeaturesData {
  features: L2aFeature[];
}

// ---- Connections (AI-inferred edges) types -----------------------------------

export interface ConnectionEdge {
  source: string;
  target: string;
  relation: EdgeType;
  confidence: number;
  rationale: string;
}

export interface ConnectionsData {
  edges: ConnectionEdge[];
}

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
