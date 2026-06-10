import { useMemo, useState } from 'react';
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  type Node,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Search } from 'lucide-react';
import type { Graph, GraphNode, NodeType } from '../types';
import { toFlow } from '../layout';
import { AtlasNode } from './CustomNode';
import { DetailPanel } from './DetailPanel';
import { NODE_KIND } from '../lib/nodeMeta';

const nodeTypes = { atlas: AtlasNode };
const ORDER: NodeType[] = [
  'route', 'controller', 'service', 'table', 'event', 'queue', 'worker',
  'guard', 'interceptor', 'pipe', 'middleware',
];

export function GraphCanvas({ graph }: { graph: Graph }) {
  const base = useMemo(() => toFlow(graph), [graph]);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [query, setQuery] = useState('');

  const { nodes, edges } = useMemo(() => {
    if (!query.trim()) return base;
    const q = query.toLowerCase();
    const visible = new Set(
      base.nodes
        .filter((n) => (n.data.node as GraphNode).name.toLowerCase().includes(q))
        .map((n) => n.id),
    );
    return {
      nodes: base.nodes.map((n) => ({ ...n, hidden: !visible.has(n.id) })),
      edges: base.edges.map((e) => ({
        ...e,
        hidden: !visible.has(e.source) || !visible.has(e.target),
      })),
    };
  }, [base, query]);

  return (
    <div className="relative h-full w-full">
      {/* search */}
      <div className="absolute left-4 top-4 z-10">
        <div className="glass flex items-center gap-2 rounded-xl px-3 py-2 shadow-lg">
          <Search size={14} className="text-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search nodes…"
            className="w-52 bg-transparent text-sm text-fg placeholder:text-faint focus:outline-none"
          />
          {query && (
            <kbd
              onClick={() => setQuery('')}
              className="cursor-pointer rounded bg-white/5 px-1.5 font-mono text-[10px] text-muted hover:text-fg"
            >
              esc
            </kbd>
          )}
        </div>
      </div>

      {/* legend — only the node types present in this graph */}
      <div className="absolute right-4 top-4 z-10 flex flex-wrap justify-end gap-1.5">
        {ORDER.filter((t) => graph.stats[t] > 0).map((t) => (
          <div
            key={t}
            className="glass flex items-center gap-1.5 rounded-lg px-2.5 py-1.5"
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: NODE_KIND[t].color, boxShadow: `0 0 8px ${NODE_KIND[t].color}` }}
            />
            <span className="font-mono text-[9px] uppercase tracking-wider text-muted">
              {NODE_KIND[t].label}
            </span>
          </div>
        ))}
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.2}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, n: Node) => setSelected(n.data.node as GraphNode)}
        onPaneClick={() => setSelected(null)}
      >
        <Background variant={BackgroundVariant.Dots} gap={26} size={1} color="#ffffff14" />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          maskColor="rgba(7,8,12,0.78)"
          nodeColor={(n) => NODE_KIND[(n.data?.node as GraphNode)?.type ?? 'service'].color}
          nodeStrokeWidth={0}
        />
      </ReactFlow>

      <DetailPanel node={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
