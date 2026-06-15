import { Network, Activity, FolderTree, ShieldCheck, Layers, Boxes, Globe, GitBranch, Workflow } from 'lucide-react';
import type { Graph, NodeType } from '../types';
import { NODE_KIND } from '../lib/nodeMeta';
import { cn } from '../lib/utils';

type View = 'graph' | 'health' | 'files' | 'compliance' | 'system' | 'features' | 'api' | 'flows' | 'flow' | NodeType;

const NODE_ORDER: NodeType[] = [
  'route', 'controller', 'service', 'table', 'event', 'queue', 'worker',
  'guard', 'interceptor', 'pipe', 'middleware',
];

// Pluralize the title-cased label, e.g. "ROUTE" → "Routes"
function pluralize(label: string): string {
  const word = label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
  if (word.endsWith('ware')) return word + 's'; // middleware → middlewares
  if (word.endsWith('s')) return word; // already plural
  return word + 's';
}

interface SidebarProps {
  graph: Graph;
  view: View;
  onViewChange: (v: View) => void;
}

export function Sidebar({ graph, view, onViewChange }: SidebarProps) {
  const activeTypes = NODE_ORDER.filter((t) => graph.stats[t] > 0);

  return (
    <nav className="glass flex w-[200px] shrink-0 flex-col gap-0.5 overflow-y-auto rounded-3xl p-2">
      {/* Graph view item */}
      <SidebarItem
        label="Graph"
        icon={<Network size={15} strokeWidth={2} />}
        color="#2dd4bf"
        isActive={view === 'graph'}
        onClick={() => onViewChange('graph')}
      />

      {/* Health view item */}
      <SidebarItem
        label="Health"
        icon={<Activity size={15} strokeWidth={2} />}
        color="#f87171"
        isActive={view === 'health'}
        badge={
          (graph.health?.summary.hotspotCount ?? 0) > 0
            ? graph.health!.summary.hotspotCount
            : undefined
        }
        onClick={() => onViewChange('health')}
      />

      {/* Compliance view item */}
      <SidebarItem
        label="Compliance"
        icon={<ShieldCheck size={15} strokeWidth={2} />}
        color={
          (graph.violations?.length ?? 0) > 0 ? '#f87171' : '#94a3b8'
        }
        isActive={view === 'compliance'}
        badge={
          (graph.violations?.length ?? 0) > 0
            ? graph.violations!.length
            : undefined
        }
        badgeColor="#f87171"
        onClick={() => onViewChange('compliance')}
      />

      {/* Layers group — L1 now, L2–L5 slot in here */}
      <div className="mx-2 my-1.5 border-t border-line" />

      <p className="px-3 pb-0.5 pt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-faint">
        Layers
      </p>

      <SidebarItem
        label="System · L1"
        icon={<Layers size={15} strokeWidth={2} />}
        color="#a78bfa"
        isActive={view === 'system'}
        onClick={() => onViewChange('system')}
      />

      <SidebarItem
        label="Features · L2a"
        icon={<Boxes size={15} strokeWidth={2} />}
        color="#38bdf8"
        isActive={view === 'features'}
        onClick={() => onViewChange('features')}
      />

      <SidebarItem
        label="API & Screens · L2b"
        icon={<Globe size={15} strokeWidth={2} />}
        color="#34d399"
        isActive={view === 'api'}
        onClick={() => onViewChange('api')}
      />

      <SidebarItem
        label="Flows · L3"
        icon={<GitBranch size={15} strokeWidth={2} />}
        color="#f472b6"
        isActive={view === 'flows'}
        onClick={() => onViewChange('flows')}
      />

      <SidebarItem
        label="Files · L4"
        icon={<FolderTree size={15} strokeWidth={2} />}
        color="#2dd4bf"
        isActive={view === 'files'}
        badge={
          (graph.files?.cycles.length ?? 0) > 0
            ? graph.files!.cycles.length
            : undefined
        }
        badgeColor="#f87171"
        onClick={() => onViewChange('files')}
      />

      <SidebarItem
        label="Function Flow · L5"
        icon={<Workflow size={15} strokeWidth={2} />}
        color="#818cf8"
        isActive={view === 'flow'}
        onClick={() => onViewChange('flow')}
      />

      {activeTypes.length > 0 && (
        <div className="mx-2 my-1.5 border-t border-line" />
      )}

      {activeTypes.map((type) => {
        const { label, color, Icon } = NODE_KIND[type];
        const count = graph.stats[type];
        return (
          <SidebarItem
            key={type}
            label={pluralize(label)}
            icon={<Icon size={15} strokeWidth={2} />}
            color={color}
            count={count}
            isActive={view === type}
            onClick={() => onViewChange(type)}
          />
        );
      })}
    </nav>
  );
}

interface SidebarItemProps {
  label: string;
  icon: React.ReactNode;
  color: string;
  count?: number;
  /** A small alert badge (e.g. hotspot count) shown in the accent color */
  badge?: number;
  /** Override the badge's accent colour (defaults to `color`) */
  badgeColor?: string;
  isActive: boolean;
  onClick: () => void;
}

function SidebarItem({ label, icon, color, count, badge, badgeColor, isActive, onClick }: SidebarItemProps) {
  const resolvedBadgeColor = badgeColor ?? color;
  return (
    <button
      onClick={onClick}
      className={cn(
        'group relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left',
        'transition-all duration-150',
        isActive
          ? 'bg-white/[0.07] text-fg'
          : 'text-muted hover:bg-white/[0.04] hover:text-fg',
      )}
    >
      {/* left accent bar for active state */}
      {isActive && (
        <span
          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
          style={{ background: color, boxShadow: `0 0 8px ${color}88` }}
        />
      )}

      <span
        className="grid h-6 w-6 shrink-0 place-items-center rounded-md transition-colors"
        style={isActive ? { color } : { color: 'inherit' }}
      >
        {icon}
      </span>

      <span className="flex-1 text-[13px] font-medium leading-none">{label}</span>

      {count !== undefined && (
        <span
          className={cn(
            'rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums',
            isActive ? 'bg-white/10 text-fg' : 'bg-white/5 text-faint',
          )}
        >
          {count}
        </span>
      )}

      {badge !== undefined && (
        <span
          className="rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums"
          style={{
            background: `${resolvedBadgeColor}22`,
            color: resolvedBadgeColor,
            border: `1px solid ${resolvedBadgeColor}40`,
          }}
        >
          {badge}
        </span>
      )}
    </button>
  );
}
