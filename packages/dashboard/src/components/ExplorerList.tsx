import { motion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import type { Graph, GraphNode, NodeType } from '../types';
import { NODE_KIND } from '../lib/nodeMeta';
import { cn } from '../lib/utils';

interface ExplorerListProps {
  graph: Graph;
  type: NodeType;
  onSelect: (node: GraphNode) => void;
}

export function ExplorerList({ graph, type, onSelect }: ExplorerListProps) {
  const { label, color, Icon } = NODE_KIND[type];
  const nodes = graph.nodes.filter((n) => n.type === type);

  // Build an edge summary per node
  const edgeMap = new Map<string, { outgoing: number; incoming: number }>();
  for (const node of nodes) {
    edgeMap.set(node.id, { outgoing: 0, incoming: 0 });
  }
  for (const edge of graph.edges) {
    const src = edgeMap.get(edge.source);
    if (src) src.outgoing += 1;
    const tgt = edgeMap.get(edge.target);
    if (tgt) tgt.incoming += 1;
  }

  const pluralLabel =
    label.charAt(0).toUpperCase() + label.slice(1).toLowerCase() + (label.endsWith('S') ? '' : 's');

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* header */}
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
          style={{ background: `${color}1a`, color }}
        >
          <Icon size={17} strokeWidth={2} />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold leading-none text-fg">
            {pluralLabel}
          </h2>
          <p className="mt-0.5 font-mono text-[10px] text-faint">
            {nodes.length} {nodes.length === 1 ? 'node' : 'nodes'}
          </p>
        </div>
      </div>

      {/* list */}
      <div className="flex-1 overflow-y-auto p-3">
        {nodes.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <p className="font-mono text-xs text-faint">No {label.toLowerCase()}s found.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {nodes.map((node, i) => (
              <NodeCard
                key={node.id}
                node={node}
                color={color}
                Icon={Icon}
                edges={edgeMap.get(node.id) ?? { outgoing: 0, incoming: 0 }}
                index={i}
                onSelect={onSelect}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface NodeCardProps {
  node: GraphNode;
  color: string;
  Icon: LucideIcon;
  edges: { outgoing: number; incoming: number };
  index: number;
  onSelect: (node: GraphNode) => void;
}

function NodeCard({ node, color, Icon, edges, index, onSelect }: NodeCardProps) {
  return (
    <motion.button
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.018, duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      onClick={() => onSelect(node)}
      className={cn(
        'glass group w-full rounded-xl px-4 py-3 text-left',
        'transition-all duration-150 hover:-translate-y-px hover:bg-white/[0.06]',
        'focus:outline-none focus-visible:ring-1 focus-visible:ring-white/20',
      )}
    >
      <div className="flex items-center gap-3">
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors"
          style={{ background: `${color}18`, color }}
        >
          <Icon size={15} strokeWidth={2} />
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium leading-snug text-fg">{node.name}</p>
          {node.file && (
            <p className="truncate font-mono text-[10px] leading-snug text-faint">
              {node.file}
              {node.line ? <span>:{node.line}</span> : null}
            </p>
          )}
        </div>

        {/* edge chips */}
        <div className="flex shrink-0 items-center gap-1.5">
          {edges.outgoing > 0 && (
            <EdgeChip label={`${edges.outgoing} out`} color={color} />
          )}
          {edges.incoming > 0 && (
            <EdgeChip label={`${edges.incoming} in`} color="#565d70" />
          )}
        </div>
      </div>
    </motion.button>
  );
}

function EdgeChip({ label, color }: { label: string; color: string }) {
  return (
    <span
      className="rounded-md px-1.5 py-0.5 font-mono text-[9px] tabular-nums"
      style={{
        background: `${color}18`,
        color,
        border: `1px solid ${color}30`,
      }}
    >
      {label}
    </span>
  );
}
