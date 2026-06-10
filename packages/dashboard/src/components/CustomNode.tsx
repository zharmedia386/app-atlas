import { memo } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import type { GraphNode } from '../types';
import { NODE_KIND } from '../lib/nodeMeta';
import { cn } from '../lib/utils';

function AtlasNodeImpl({ data, selected }: NodeProps<{ node: GraphNode }>) {
  const n = data.node;
  const kind = NODE_KIND[n.type];
  const { Icon, color, label } = kind;
  const sub =
    n.type === 'route'
      ? String((n.meta?.method ?? '') + ' ' + (n.meta?.path ?? '')).trim()
      : n.file;

  return (
    <div
      className={cn(
        'group relative w-[240px] rounded-xl px-3.5 py-3 transition-all duration-200',
        'glass',
        selected ? 'ring-1' : 'hover:-translate-y-0.5',
      )}
      title={n.name}
      style={{
        boxShadow: selected
          ? `0 0 0 1px ${color}, 0 12px 40px -8px ${color}55`
          : '0 8px 24px -12px rgba(0,0,0,0.7)',
        // @ts-expect-error css var
        '--tw-ring-color': color,
      }}
    >
      <Handle type="target" position={Position.Left} />
      {/* accent rail */}
      <span
        className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full"
        style={{ background: color, boxShadow: `0 0 12px ${color}` }}
      />
      <div className="flex items-center gap-2.5 pl-1.5">
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
          style={{ background: `${color}1a`, color }}
        >
          <Icon size={16} strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <div
            className="font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
            style={{ color }}
          >
            {label}
          </div>
          <div className="text-[13px] font-medium leading-snug text-fg [overflow-wrap:anywhere]">
            {n.name}
          </div>
        </div>
      </div>
      {sub && (
        <div className="mt-1.5 pl-1.5 font-mono text-[10px] leading-snug text-faint [overflow-wrap:anywhere]">
          {sub}
        </div>
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

export const AtlasNode = memo(AtlasNodeImpl);
