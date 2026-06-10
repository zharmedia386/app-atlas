import { useMemo, useState } from 'react';
import ReactFlow, { Background, Controls, MiniMap, type Node } from 'reactflow';
import 'reactflow/dist/style.css';
import type { Graph, GraphNode } from '../types';
import { toFlow } from '../layout';
import { SourcePanel } from './SourcePanel';

export function ArchitectureGraph({ graph }: { graph: Graph }) {
  const { nodes, edges } = useMemo(() => toFlow(graph), [graph]);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    if (!query) return nodes;
    const q = query.toLowerCase();
    return nodes.map((n) => ({ ...n, hidden: !String(n.data.label).toLowerCase().includes(q) }));
  }, [nodes, query]);

  return (
    <div style={{ position: 'relative', height: 'calc(100vh - 140px)' }}>
      <input
        placeholder="Search nodes…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ position: 'absolute', zIndex: 5, top: 8, left: 8, padding: 6, width: 220 }}
      />
      <ReactFlow
        nodes={filtered}
        edges={edges}
        fitView
        onNodeClick={(_, n: Node) => setSelected(n.data.raw as GraphNode)}
      >
        <Background />
        <Controls />
        <MiniMap />
      </ReactFlow>
      <SourcePanel node={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
