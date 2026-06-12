import { useMemo, useState } from 'react';
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  type Node,
  type Edge,
} from 'reactflow';
import 'reactflow/dist/style.css';
import dagre from '@dagrejs/dagre';
import { FolderTree, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import type { Graph, FileGraph } from '../types';
import { cn } from '../lib/utils';

const FILE_W = 196;
const FILE_H = 48;

const TEAL = '#2dd4bf';
const RED = '#f87171';
const NODE_BG = '#11131b';

interface FilesViewProps {
  graph: Graph;
}

// Build the set of node IDs that appear in any cycle
function buildCycleSet(cycles: string[][]): Set<string> {
  const s = new Set<string>();
  for (const cycle of cycles) {
    for (const id of cycle) s.add(id);
  }
  return s;
}

// Build the set of edges that connect two cycle members
function buildCycleEdgeSet(edges: FileGraph['edges'], cycleSet: Set<string>): Set<string> {
  const s = new Set<string>();
  for (const e of edges) {
    if (cycleSet.has(e.source) && cycleSet.has(e.target)) s.add(e.id);
  }
  return s;
}

function basename(filePath: string): string {
  return filePath.split('/').pop() ?? filePath;
}

/**
 * Split a path into a short dir-context line + filename. The folder is usually
 * what identifies a file in framework projects (many `page.tsx`/`route.ts`/
 * `actions.ts`), so we surface the last 1-2 parent segments.
 */
function smartLabel(filePath: string): { dir: string; file: string } {
  const segs = filePath.split('/').filter(Boolean);
  const file = segs.pop() ?? filePath;
  if (segs.length === 0) return { dir: '', file };
  const tail = segs.slice(-2).join('/');
  return { dir: segs.length > 2 ? `…/${tail}` : tail, file };
}

function toFileFlow(fileGraph: FileGraph): { nodes: Node[]; edges: Edge[] } {
  const cycleSet = buildCycleSet(fileGraph.cycles);
  const cycleEdgeSet = buildCycleEdgeSet(fileGraph.edges, cycleSet);

  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'LR', nodesep: 20, ranksep: 80, marginx: 40, marginy: 40 });
  g.setDefaultEdgeLabel(() => ({}));

  for (const n of fileGraph.nodes) g.setNode(n.id, { width: FILE_W, height: FILE_H });
  for (const e of fileGraph.edges) g.setEdge(e.source, e.target);
  dagre.layout(g);

  const nodes: Node[] = fileGraph.nodes.map((n) => {
    const p = g.node(n.id);
    const isCycle = cycleSet.has(n.id);
    const { dir, file } = smartLabel(n.path);
    const accent = isCycle ? RED : TEAL;
    const label = (
      <div
        title={n.path}
        style={{
          display: 'flex',
          flexDirection: 'column',
          lineHeight: 1.2,
          width: '100%',
          textAlign: 'left',
          overflow: 'hidden',
        }}
      >
        {dir && (
          <span
            style={{
              fontSize: '8.5px',
              color: '#8b90a0',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {dir}/
          </span>
        )}
        <span
          style={{
            fontSize: '11px',
            fontWeight: 600,
            color: isCycle ? RED : '#e6e8f0',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {file}
        </span>
      </div>
    );
    return {
      id: n.id,
      position: { x: p.x - FILE_W / 2, y: p.y - FILE_H / 2 },
      data: { label, fullPath: n.path },
      width: FILE_W,
      height: FILE_H,
      style: {
        background: isCycle ? `${RED}18` : `${NODE_BG}`,
        border: `1px solid ${accent}55`,
        borderRadius: '7px',
        fontFamily: 'monospace',
        padding: '5px 9px',
        display: 'flex',
        alignItems: 'center',
        width: FILE_W,
        height: FILE_H,
        boxShadow: isCycle ? `0 0 8px ${RED}33` : 'none',
      },
    };
  });

  const edges: Edge[] = fileGraph.edges.map((e) => {
    const isCycleEdge = cycleEdgeSet.has(e.id);
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'smoothstep',
      animated: isCycleEdge,
      style: {
        stroke: isCycleEdge ? RED : '#ffffff22',
        strokeWidth: isCycleEdge ? 1.5 : 1,
      },
    };
  });

  return { nodes, edges };
}

// ---- Cycle list panel -------------------------------------------------------

function CycleList({ cycles }: { cycles: string[][] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="absolute bottom-4 left-4 z-10 max-w-xs">
      <div className="glass overflow-hidden rounded-xl shadow-lg">
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-2 px-3 py-2 text-left"
        >
          <AlertTriangle size={13} style={{ color: RED }} />
          <span className="font-mono text-[11px]" style={{ color: RED }}>
            {cycles.length} circular dep{cycles.length !== 1 ? 's' : ''}
          </span>
          <span className="ml-auto">
            {open ? (
              <ChevronDown size={13} className="text-faint" />
            ) : (
              <ChevronRight size={13} className="text-faint" />
            )}
          </span>
        </button>

        {open && (
          <div className="max-h-48 overflow-y-auto border-t border-line px-3 pb-2 pt-1">
            {cycles.map((cycle, i) => (
              <div key={i} className="mb-1.5 last:mb-0">
                <p className="font-mono text-[10px] text-faint">
                  {[...cycle, cycle[0]].map(basename).join(' → ')}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---- Main component ---------------------------------------------------------

export function FilesView({ graph }: FilesViewProps) {
  const fileGraph = graph.files;

  // Header is always rendered, even for the empty state
  const header = (
    <div className="flex items-center gap-3 border-b border-line px-5 py-4">
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
        style={{ background: `${TEAL}1a`, color: TEAL }}
      >
        <FolderTree size={17} strokeWidth={2} />
      </span>
      <div>
        <h2 className="font-display text-base font-semibold leading-none text-fg">Files</h2>
        <p className="mt-0.5 font-mono text-[10px] text-faint">File-dependency graph</p>
      </div>

      {fileGraph && fileGraph.nodes.length > 0 && (
        <div className="ml-auto flex items-center gap-3">
          <Stat label="files" value={fileGraph.nodes.length} color={TEAL} />
          <Stat label="imports" value={fileGraph.edges.length} color="#94a3b8" />
          {fileGraph.cycles.length > 0 && (
            <Stat label="cycles" value={fileGraph.cycles.length} color={RED} />
          )}
        </div>
      )}
    </div>
  );

  if (!fileGraph || fileGraph.nodes.length === 0) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        {header}
        <div className="flex flex-1 items-center justify-center">
          <div className="glass flex flex-col items-center gap-3 rounded-2xl px-10 py-8 text-center">
            <FolderTree size={28} className="text-faint" />
            <div>
              <div className="font-display text-sm font-medium text-fg">No file graph data</div>
              <div className="mt-1 font-mono text-xs text-faint">
                Run{' '}
                <span style={{ color: TEAL }}>appatlas scan --files</span> to generate the file-dependency graph.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {header}

      {/* Canvas — full remaining height */}
      <div className="relative flex-1">
        <FileCanvas fileGraph={fileGraph} />
      </div>
    </div>
  );
}

// ---- Canvas sub-component (memoised layout) ---------------------------------

function FileCanvas({ fileGraph }: { fileGraph: FileGraph }) {
  const { nodes, edges } = useMemo(() => toFileFlow(fileGraph), [fileGraph]);
  const hasCycles = fileGraph.cycles.length > 0;

  return (
    <div className="relative h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        minZoom={0.05}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
      >
        <Background variant={BackgroundVariant.Dots} gap={26} size={1} color="#ffffff14" />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          maskColor="rgba(7,8,12,0.78)"
          nodeColor={(n: Node) => {
            const style = n.style as React.CSSProperties | undefined;
            // Use border colour as proxy: red for cycle nodes, teal otherwise
            const border = typeof style?.border === 'string' ? style.border : '';
            return border.includes(RED) ? RED : TEAL;
          }}
          nodeStrokeWidth={0}
        />
      </ReactFlow>

      {hasCycles && <CycleList cycles={fileGraph.cycles} />}
    </div>
  );
}

// ---- Tiny stat chip ---------------------------------------------------------

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div
      className={cn('flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-[11px]')}
      style={{ background: `${color}12`, border: `1px solid ${color}30`, color }}
    >
      <span className="tabular-nums font-semibold">{value}</span>
      <span className="text-[10px] opacity-70">{label}</span>
    </div>
  );
}
