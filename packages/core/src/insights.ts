import type { Graph } from './types.js';
import { overview } from './query.js';
import { subsystems } from './subsystems.js';
import { routeSequence } from './sequence.js';

// ---------------------------------------------------------------------------
// Layer types
// ---------------------------------------------------------------------------

export type InsightLayer =
  | 'l1-system'
  | 'l2a-features'
  | 'l2b-api'
  | 'l3-sequence'
  | 'l4-files'
  | 'l5-flow'
  | 'connections';

// ---------------------------------------------------------------------------
// StoredInsight — on-disk shape
// ---------------------------------------------------------------------------

export interface StoredInsight<T = unknown> {
  layer: InsightLayer;
  /** Schema version for forward-compat migrations. */
  version: number;
  /** Content hash of the graph at generation time. */
  graphHash: string;
  /** ISO-8601 timestamp. */
  generatedAt: string;
  data: T;
}

// ---------------------------------------------------------------------------
// graphHash — stable FNV-1a (32-bit) → base36
// ---------------------------------------------------------------------------

function fnv1a32(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    // Multiply by FNV prime 16777619 as 32-bit unsigned
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Produce a deterministic, stable content hash for a Graph.
 *
 * Strategy:
 *   - Sort node ids lexicographically.
 *   - Sort edge keys as `relation:source->target` lexicographically.
 *   - Concatenate into a single string, run FNV-1a 32-bit hash → base36.
 *
 * Any node id change, any edge addition/removal/relation change will produce
 * a different hash. The hash does NOT depend on array ordering in the original
 * graph, nor on timestamps or runtime values.
 */
export function graphHash(graph: Graph): string {
  const nodeKeys = graph.nodes.map((n) => n.id).sort();
  const edgeKeys = graph.edges
    .map((e) => `${e.relation}:${e.source}->${e.target}`)
    .sort();

  const input = nodeKeys.join('\x00') + '\x01' + edgeKeys.join('\x00');
  return fnv1a32(input).toString(36);
}

// ---------------------------------------------------------------------------
// buildLayerInputs
// ---------------------------------------------------------------------------

/**
 * Build the structured slice of graph data an agent needs to synthesize the
 * given insight layer.
 *
 * Fully implemented: `l1-system`, `l2a-features`, `connections`.
 * Remaining layers return a minimal `{ note }` stub.
 */
export function buildLayerInputs(graph: Graph, layer: InsightLayer): object {
  if (layer === 'l1-system') {
    return buildL1Inputs(graph);
  }
  if (layer === 'l2a-features') {
    return buildL2aInputs(graph);
  }
  if (layer === 'connections') {
    return buildConnectionsInputs(graph);
  }
  if (layer === 'l3-sequence') {
    return buildL3SequenceInputs(graph);
  }
  return { note: `Layer "${layer}" is not yet supported in this increment.` };
}

function buildL2aInputs(graph: Graph): object {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const subs = subsystems(graph);

  // Map each node id to the subsystem names it belongs to
  // (a node can appear in multiple subsystems when subsystems overlap)
  const nodeToFeatures = new Map<string, string[]>();
  for (const s of subs) {
    for (const id of s.nodeIds) {
      const existing = nodeToFeatures.get(id) ?? [];
      existing.push(s.name);
      nodeToFeatures.set(id, existing);
    }
  }

  const subsystemsSummary = subs.map((s) => ({
    name: s.name,
    nodeCount: s.nodeCount,
    counts: s.counts,
  }));

  const members = subs.map((s) => ({
    name: s.name,
    nodes: s.nodeIds.map((id) => {
      const n = byId.get(id);
      return { id, type: n?.type ?? 'unknown', name: n?.name ?? id };
    }),
  }));

  // Cross-edges: edges whose source and target belong to DIFFERENT subsystems
  // "Belongs to" is the set of feature names for that node id.
  // An edge is cross if the two feature-name sets are disjoint.
  const crossEdges: Array<{
    source: string;
    target: string;
    relation: string;
    fromFeature: string;
    toFeature: string;
  }> = [];

  for (const edge of graph.edges) {
    const fromFeatures = nodeToFeatures.get(edge.source) ?? [];
    const toFeatures = nodeToFeatures.get(edge.target) ?? [];

    // Find pairs (from, to) that are different subsystem names
    for (const from of fromFeatures) {
      for (const to of toFeatures) {
        if (from !== to) {
          crossEdges.push({
            source: edge.source,
            target: edge.target,
            relation: edge.relation,
            fromFeature: from,
            toFeature: to,
          });
          // Only add once per edge (first differing pair)
          break;
        }
      }
      if (crossEdges[crossEdges.length - 1]?.source === edge.source &&
          crossEdges[crossEdges.length - 1]?.target === edge.target) {
        break;
      }
    }
  }

  return { subsystems: subsystemsSummary, members, crossEdges };
}

function buildConnectionsInputs(graph: Graph): object {
  // Build degree map (undirected: count each edge endpoint)
  const degree = new Map<string, number>();
  for (const n of graph.nodes) {
    degree.set(n.id, 0);
  }
  for (const e of graph.edges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }

  const orphans: string[] = [];
  const weaklyConnected: string[] = [];
  for (const [id, deg] of degree) {
    if (deg === 0) orphans.push(id);
    else if (deg === 1) weaklyConnected.push(id);
  }

  const nodes = graph.nodes.map((n) => ({
    id: n.id,
    type: n.type,
    name: n.name,
    file: n.file,
  }));

  const edges = graph.edges.map((e) => ({
    source: e.source,
    target: e.target,
    relation: e.relation,
  }));

  return { nodes, edges, orphans, weaklyConnected };
}

function buildL3SequenceInputs(graph: Graph): object {
  const routeNodes = graph.nodes.filter((n) => n.type === 'route');

  const routes = routeNodes.map((n) => ({
    id: n.id,
    method: typeof n.meta?.['method'] === 'string' ? n.meta['method'] : undefined,
    path: typeof n.meta?.['path'] === 'string' ? n.meta['path'] : n.name,
  }));

  const traces = routeNodes.map((n) => {
    // routeSequence is resilient — returns null when route not found
    const seq = routeSequence(graph, n.id);
    return {
      route: n.id,
      participants: (seq?.participants ?? []).map((p) => ({
        id: p.id,
        type: p.type,
        name: p.name,
      })),
      steps: seq?.messages ?? [],
    };
  });

  const orphanRoutes = traces
    .filter((t) => t.steps.length === 0)
    .map((t) => t.route);

  return { routes, traces, orphanRoutes };
}

// ---------------------------------------------------------------------------
// Keywords that indicate an external/infrastructure service dependency.
// A dependency name is an "externalHint" if it contains any of these strings
// (case-insensitive substring match).
// ---------------------------------------------------------------------------
const EXTERNAL_KEYWORDS = [
  'redis', 'ioredis', '@upstash',
  's3', 'aws-sdk', '@aws-sdk',
  'minio',
  'gcs', '@google-cloud/storage',
  'cloudinary',
  'stripe',
  'liveblocks',
  'inngest',
  'sentry',
  'clerk',
  'next-auth', 'better-auth',
  'kafka',
  'rabbitmq', 'amqplib',
  'bullmq', 'bull',
  'elasticsearch', 'opensearch',
  'mongodb', 'mongoose',
  'supabase',
  'firebase',
  'pusher', 'ably',
  'twilio',
  'sendgrid', 'resend', 'nodemailer',
  'openai', 'anthropic', '@ai-sdk', 'langchain',
  'pinecone', 'weaviate',
  'graphql', 'trpc',
  'socket.io', 'ws',
];

function buildL1Inputs(graph: Graph): object {
  const deps = graph.dependencies ?? [];

  // Frameworks: distinct meta.framework values across route nodes,
  // plus 'nestjs' if any controller node exists.
  const frameworkSet = new Set<string>();
  for (const n of graph.nodes) {
    if (n.type === 'route' && typeof n.meta?.['framework'] === 'string') {
      frameworkSet.add(n.meta['framework'] as string);
    }
    if (n.type === 'controller') {
      frameworkSet.add('nestjs');
    }
  }
  const frameworks = [...frameworkSet].sort();

  // ORMs: distinct meta.orm values across table nodes.
  // Also infer from file extension (.prisma) or from known ORM package names in deps.
  const ormSet = new Set<string>();
  for (const n of graph.nodes) {
    if (n.type === 'table') {
      if (typeof n.meta?.['orm'] === 'string') {
        ormSet.add(n.meta['orm'] as string);
      }
      // Infer prisma from file extension if meta.orm not set
      if (!n.meta?.['orm'] && n.file && n.file.endsWith('.prisma')) {
        ormSet.add('prisma');
      }
    }
  }
  // Fallback: infer ORM from dependency names when the graph has table nodes but no orm tags
  if (graph.nodes.some((n) => n.type === 'table')) {
    if (deps.some((d) => d === 'prisma' || d === '@prisma/client')) ormSet.add('prisma');
    if (deps.some((d) => d === 'drizzle-orm' || d.startsWith('drizzle-'))) ormSet.add('drizzle');
    if (deps.some((d) => d === 'typeorm')) ormSet.add('typeorm');
    if (deps.some((d) => d === 'sequelize')) ormSet.add('sequelize');
    if (deps.some((d) => d === 'mongoose')) ormSet.add('mongoose');
  }
  const orms = [...ormSet].sort();

  // dataStores: table node names
  const dataStores = graph.nodes
    .filter((n) => n.type === 'table')
    .map((n) => n.name);

  // externalHints: dep names that match any EXTERNAL_KEYWORDS keyword (substring, case-insensitive)
  const externalHints = deps.filter((dep) => {
    const lower = dep.toLowerCase();
    return EXTERNAL_KEYWORDS.some((kw) => lower.includes(kw));
  });

  return {
    dependencies: deps,
    frameworks,
    orms,
    dataStores,
    externalHints,
    stats: overview(graph),
  };
}
