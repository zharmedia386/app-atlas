import { useEffect, useMemo, useState, useCallback, type RefObject, type Ref } from 'react';
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  useReactFlow,
  ReactFlowProvider,
  type Node,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Search, X, LayoutGrid, Sparkles } from 'lucide-react';
import type { ConnectionEdge, ConnectionsData, Graph, GraphNode, NodeType, StoredInsight } from '../types';
import { fetchInsights } from '../api';
import { toFlow, type RankDir } from '../layout';
import { AtlasNode } from './CustomNode';
import { NODE_KIND } from '../lib/nodeMeta';
import { cn } from '../lib/utils';

const nodeTypes = { atlas: AtlasNode };
const ORDER: NodeType[] = [
  'route', 'controller', 'service', 'table', 'event', 'queue', 'worker',
  'guard', 'interceptor', 'pipe', 'middleware',
];

const LAYOUT_OPTIONS: { value: RankDir; label: string }[] = [
  { value: 'LR', label: 'LR' },
  { value: 'TB', label: 'TB' },
  { value: 'RL', label: 'RL' },
  { value: 'BT', label: 'BT' },
];

interface GraphCanvasProps {
  graph: Graph;
  selected: GraphNode | null;
  onSelect: (node: GraphNode | null) => void;
  containerRef: RefObject<HTMLDivElement | null> | Ref<HTMLDivElement>;
  focusId: string | null;
  onFocus: (id: string) => void;
  onClearFocus: () => void;
}

/** BFS from startId over edges, returns all reachable node ids (inclusive). */
function computeDownstreamSet(graph: Graph, startId: string): Set<string> {
  const reachable = new Set<string>([startId]);
  const queue = [startId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of graph.edges) {
      if (edge.source === current && !reachable.has(edge.target)) {
        reachable.add(edge.target);
        queue.push(edge.target);
      }
    }
  }
  return reachable;
}

function GraphCanvasInner({
  graph,
  selected,
  onSelect,
  containerRef,
  focusId,
  onClearFocus,
}: GraphCanvasProps) {
  const [query, setQuery] = useState('');
  const [rankdir, setRankdir] = useState<RankDir>('LR');
  const [showInferred, setShowInferred] = useState(false);
  const [inferredEdges, setInferredEdges] = useState<ConnectionEdge[]>([]);
  const { fitView } = useReactFlow();

  // Fetch inferred edges once from /api/insights
  useEffect(() => {
    fetchInsights()
      .then((res) => {
        const layer = res.layers['connections'] as StoredInsight<ConnectionsData> | undefined;
        if (layer?.data?.edges) {
          setInferredEdges(layer.data.edges);
        }
      })
      .catch(() => {
        // silently ignore — overlay is optional
      });
  }, []);

  const base = useMemo(() => toFlow(graph, rankdir), [graph, rankdir]);

  // When rankdir changes we want to re-fit
  const handleRankdirChange = useCallback(
    (dir: RankDir) => {
      setRankdir(dir);
      // fitView runs after the next render via setTimeout
      setTimeout(() => { void fitView({ duration: 400, padding: 0.2 }); }, 50);
    },
    [fitView],
  );

  // Focused node name for the chip
  const focusedNodeName = useMemo(() => {
    if (!focusId) return null;
    return graph.nodes.find((n) => n.id === focusId)?.name ?? focusId;
  }, [graph, focusId]);

  const downstreamSet = useMemo(
    () => (focusId ? computeDownstreamSet(graph, focusId) : null),
    [graph, focusId],
  );

  const { nodes, edges } = useMemo(() => {
    const withSelected = base.nodes.map((n) => ({
      ...n,
      selected: selected?.id === n.id,
    }));

    const q = query.trim().toLowerCase();
    const searchVisible: Set<string> | null = q
      ? new Set(
          withSelected
            .filter((n) => (n.data.node as GraphNode).name.toLowerCase().includes(q))
            .map((n) => n.id),
        )
      : null;

    const mappedNodes = withSelected.map((n) => {
      const inSearch = !searchVisible || searchVisible.has(n.id);
      const inFocus = !downstreamSet || downstreamSet.has(n.id);
      return { ...n, hidden: !inSearch || !inFocus };
    });

    const visibleNodeIds = new Set(mappedNodes.filter((n) => !n.hidden).map((n) => n.id));
    const graphNodeIds = new Set(graph.nodes.map((n) => n.id));

    // Build the set of existing real edge source->target pairs for dedup
    const existingEdgePairs = new Set(base.edges.map((e) => `${e.source}->${e.target}`));

    const realEdges = base.edges.map((e) => ({
      ...e,
      hidden: !visibleNodeIds.has(e.source) || !visibleNodeIds.has(e.target),
    }));

    // Build AI-inferred edges when the toggle is on
    const aiEdges = showInferred
      ? inferredEdges
          .filter(
            (ie) =>
              graphNodeIds.has(ie.source) &&
              graphNodeIds.has(ie.target) &&
              !existingEdgePairs.has(`${ie.source}->${ie.target}`),
          )
          .map((ie) => ({
            id: `inferred:${ie.source}->${ie.target}`,
            source: ie.source,
            target: ie.target,
            label: `~${Math.round(ie.confidence * 100)}%`,
            animated: false,
            hidden: !visibleNodeIds.has(ie.source) || !visibleNodeIds.has(ie.target),
            style: {
              strokeDasharray: '5 4',
              stroke: '#fbbf24',
              opacity: 0.7,
            },
            markerEnd: { type: MarkerType.ArrowClosed, color: '#fbbf24' },
            data: { rationale: ie.rationale, inferred: true },
            title: ie.rationale,
            labelStyle: { fill: '#fbbf2499', fontSize: 9, fontFamily: 'monospace' },
            labelBgStyle: { fill: 'transparent' },
          }))
      : [];

    return {
      nodes: mappedNodes,
      edges: [...realEdges, ...aiEdges],
    };
  }, [base, query, selected, downstreamSet, showInferred, inferredEdges, graph.nodes]);

  return (
    <div ref={containerRef as Ref<HTMLDivElement>} className="relative h-full w-full">
      {/* Top-left: search + layout controls */}
      <div className="absolute left-4 top-4 z-10 flex flex-col gap-2">
        {/* search */}
        <div className="glass flex items-center gap-2 rounded-xl px-3 py-2 shadow-lg">
          <Search size={14} className="text-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search nodes…"
            className="w-44 bg-transparent text-sm text-fg placeholder:text-faint focus:outline-none"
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

        {/* layout segmented control */}
        <div className="glass flex items-center gap-1 rounded-xl px-2 py-1.5 shadow-lg">
          <LayoutGrid size={12} className="mr-1 shrink-0 text-faint" />
          {LAYOUT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => handleRankdirChange(opt.value)}
              className={cn(
                'rounded-lg px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest transition-colors',
                rankdir === opt.value
                  ? 'bg-white/10 text-fg'
                  : 'text-muted hover:text-fg',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* AI edges toggle */}
        <button
          onClick={() => setShowInferred((v) => !v)}
          className={cn(
            'glass flex items-center gap-2 rounded-xl px-3 py-1.5 shadow-lg transition-colors',
            showInferred
              ? 'text-fg'
              : 'text-muted hover:text-fg',
          )}
          style={showInferred ? { border: '1px solid #fbbf2450' } : undefined}
          title="Toggle AI-inferred edges"
        >
          <Sparkles size={12} className={cn(showInferred ? 'text-[#fbbf24]' : 'text-faint')} />
          <span className="font-mono text-[10px] uppercase tracking-widest">AI edges</span>
          {inferredEdges.length > 0 && (
            <span
              className="rounded px-1 py-0.5 font-mono text-[9px] tabular-nums"
              style={
                showInferred
                  ? { background: '#fbbf2420', color: '#fbbf24', border: '1px solid #fbbf2440' }
                  : { background: 'rgba(255,255,255,0.06)', color: 'var(--color-faint, #4b5563)' }
              }
            >
              {inferredEdges.length}
            </span>
          )}
        </button>
      </div>

      {/* Focus chip — shown when a subgraph is focused */}
      {focusId && focusedNodeName && (
        <div className="absolute left-1/2 top-4 z-10 -translate-x-1/2">
          <div className="glass flex items-center gap-2 rounded-xl px-3 py-2 shadow-lg">
            <span className="font-mono text-[11px] text-muted">Focused:</span>
            <span className="font-mono text-[11px] font-semibold text-fg">{focusedNodeName}</span>
            <button
              onClick={onClearFocus}
              className="ml-1 grid h-5 w-5 place-items-center rounded-md text-faint transition-colors hover:bg-white/10 hover:text-fg"
              aria-label="Clear focus"
            >
              <X size={11} />
            </button>
          </div>
        </div>
      )}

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

        {/* AI-inferred edges legend hint — shown only when overlay is ON */}
        {showInferred && (
          <div
            className="glass flex items-center gap-1.5 rounded-lg px-2.5 py-1.5"
            style={{ border: '1px solid #fbbf2430' }}
          >
            <span
              className="font-mono text-[10px]"
              style={{ color: '#fbbf2480' }}
            >
              ▱
            </span>
            <span className="font-mono text-[9px] tracking-wider" style={{ color: '#fbbf24aa' }}>
              dashed = AI-inferred (unverified)
            </span>
          </div>
        )}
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
        onNodeClick={(_, n: Node) => onSelect(n.data.node as GraphNode)}
        onPaneClick={() => onSelect(null)}
      >
        <Background variant={BackgroundVariant.Dots} gap={26} size={1} color="var(--rf-dot-color, #ffffff14)" />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          maskColor="var(--rf-minimap-mask, rgba(7,8,12,0.78))"
          nodeColor={(n) => NODE_KIND[(n.data?.node as GraphNode)?.type ?? 'service'].color}
          nodeStrokeWidth={0}
        />
      </ReactFlow>
    </div>
  );
}

export function GraphCanvas(props: GraphCanvasProps) {
  return (
    <ReactFlowProvider>
      <GraphCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
