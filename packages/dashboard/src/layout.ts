import dagre from '@dagrejs/dagre';
import type { Node, Edge } from 'reactflow';
import type { Graph } from './types';

const COLORS: Record<string, string> = {
  route: '#2563eb', controller: '#7c3aed', service: '#059669', table: '#d97706',
};
const W = 180, H = 44;

export function toFlow(graph: Graph): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'LR', nodesep: 40, ranksep: 80 });
  g.setDefaultEdgeLabel(() => ({}));

  for (const n of graph.nodes) g.setNode(n.id, { width: W, height: H });
  for (const e of graph.edges) g.setEdge(e.source, e.target);
  dagre.layout(g);

  const nodes: Node[] = graph.nodes.map((n) => {
    const p = g.node(n.id);
    return {
      id: n.id,
      position: { x: p.x - W / 2, y: p.y - H / 2 },
      data: { label: n.name, raw: n },
      style: {
        width: W, borderRadius: 8, padding: 6, fontSize: 12, color: '#fff',
        background: COLORS[n.type] ?? '#555', border: 'none',
      },
    };
  });
  const edges: Edge[] = graph.edges.map((e) => ({
    id: e.id, source: e.source, target: e.target, label: e.relation, animated: e.relation === 'queries',
  }));
  return { nodes, edges };
}
