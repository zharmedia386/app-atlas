import dagre from '@dagrejs/dagre';
import { MarkerType, type Node, type Edge } from 'reactflow';
import type { Graph } from './types';
import { EDGE_KIND } from './lib/nodeMeta';

const W = 240;
const H = 72;

export type RankDir = 'LR' | 'TB' | 'RL' | 'BT';

export function toFlow(graph: Graph, rankdir: RankDir = 'LR'): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir, nodesep: 36, ranksep: 110, marginx: 40, marginy: 40 });
  g.setDefaultEdgeLabel(() => ({}));

  for (const n of graph.nodes) g.setNode(n.id, { width: W, height: H });
  for (const e of graph.edges) g.setEdge(e.source, e.target);
  dagre.layout(g);

  const nodes: Node[] = graph.nodes.map((n) => {
    const p = g.node(n.id);
    return {
      id: n.id,
      type: 'atlas',
      position: { x: p.x - W / 2, y: p.y - H / 2 },
      data: { node: n },
      width: W,
      height: H,
    };
  });

  const edges: Edge[] = graph.edges.map((e) => {
    const kind = EDGE_KIND[e.relation];
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'smoothstep',
      label: e.relation,
      animated: kind.animated,
      style: { stroke: kind.color, strokeOpacity: 0.55 },
      markerEnd: { type: MarkerType.ArrowClosed, color: kind.color, width: 16, height: 16 },
    };
  });

  return { nodes, edges };
}
