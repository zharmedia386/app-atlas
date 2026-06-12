import type { Graph, GraphNode, EdgeType } from './types.js';
import { traceRoute } from './subsystems.js';

export interface RouteSequence {
  route: GraphNode;
  participants: GraphNode[];
  messages: Array<{ from: string; to: string; relation: EdgeType }>;
}

/**
 * Thin wrapper over `traceRoute` that shapes the result into a sequence-diagram
 * data structure. Returns `null` when the route cannot be resolved.
 *
 * `participants` = all nodes reachable from the route (route first, preserving
 * BFS discovery order). `messages` = one entry per edge in the BFS walk, each
 * carrying the raw node ids so callers can look up names via `participants`.
 */
export function routeSequence(graph: Graph, routeIdOrName: string): RouteSequence | null {
  const trace = traceRoute(graph, routeIdOrName);
  if (!trace) return null;

  return {
    route: trace.route,
    participants: trace.nodes,
    messages: trace.steps.map((s) => ({ from: s.from, to: s.to, relation: s.relation })),
  };
}

// ---- Mermaid helpers -------------------------------------------------------

/** Replace every character that is not [A-Za-z0-9_] with underscore. */
function sanitizeId(id: string): string {
  return id.replace(/[^A-Za-z0-9_]/g, '_');
}

/**
 * Build a stable node-id → safe Mermaid token map, resolving collisions by
 * appending _1, _2, … to duplicates (first occurrence keeps the plain token).
 * Mirrors the approach in `export/mermaid.ts`.
 */
function buildTokenMap(ids: string[]): Map<string, string> {
  const map = new Map<string, string>();
  const seen = new Map<string, number>();

  for (const id of ids) {
    const base = sanitizeId(id);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    map.set(id, count === 0 ? base : `${base}_${count}`);
  }

  return map;
}

/** Escape double-quotes inside a Mermaid participant alias / message label. */
function escapeLabel(name: string): string {
  return name.replace(/"/g, '\\"');
}

/**
 * Produce a valid Mermaid `sequenceDiagram` string for the named route.
 *
 * If the route isn't found, returns `'sequenceDiagram\n  %% route not found'`.
 * Output is deterministic (preserves participant + message order from BFS).
 */
export function toMermaidSequence(graph: Graph, routeIdOrName: string): string {
  const seq = routeSequence(graph, routeIdOrName);
  if (!seq) return 'sequenceDiagram\n  %% route not found';

  const tokenMap = buildTokenMap(seq.participants.map((n) => n.id));

  const lines: string[] = ['sequenceDiagram'];

  // One participant declaration per node (in BFS order → route first)
  for (const node of seq.participants) {
    const token = tokenMap.get(node.id)!;
    lines.push(`  participant ${token} as ${escapeLabel(node.name)}`);
  }

  // One arrow per message
  for (const msg of seq.messages) {
    const fromToken = tokenMap.get(msg.from)!;
    const toToken = tokenMap.get(msg.to)!;
    lines.push(`  ${fromToken}->>+${toToken}: ${msg.relation}`);
  }

  return lines.join('\n');
}
