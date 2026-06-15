import { motion } from 'motion/react';
import { Globe, Layout } from 'lucide-react';
import type { Graph, GraphNode, Screen } from '../types';
import { NODE_KIND } from '../lib/nodeMeta';
import { cn } from '../lib/utils';

interface ApiScreensViewProps {
  graph: Graph;
  onSelect: (node: GraphNode) => void;
}

// ---- Method badge colors -------------------------------------------------------

const METHOD_COLORS: Record<string, string> = {
  GET: '#34d399',
  POST: '#38bdf8',
  PUT: '#fbbf24',
  PATCH: '#fbbf24',
  DELETE: '#f87171',
};

function methodColor(method: string): string {
  return METHOD_COLORS[method?.toUpperCase()] ?? '#94a3b8';
}

// ---- Path grouping -------------------------------------------------------------

/** Extract the first meaningful path segment for grouping, e.g. "/api/projects/:id" → "projects" */
function groupKey(path: string): string {
  // Strip leading slash, split by /
  const segments = path.replace(/^\//, '').split('/');
  // Skip blank or "api" prefix to surface the meaningful segment
  for (const seg of segments) {
    if (seg && seg !== 'api') return seg;
  }
  return '/';
}

function groupBy<T>(items: T[], keyFn: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = keyFn(item);
    const existing = map.get(key);
    if (existing) {
      existing.push(item);
    } else {
      map.set(key, [item]);
    }
  }
  return map;
}

// ---- Downstream chip -----------------------------------------------------------

interface DownstreamChip {
  name: string;
  nodeType: string;
}

function resolveDownstream(graph: Graph, routeId: string): DownstreamChip[] {
  const chips: DownstreamChip[] = [];
  for (const edge of graph.edges) {
    if (edge.source !== routeId) continue;
    if (edge.relation !== 'queries' && edge.relation !== 'dependsOn') continue;
    const target = graph.nodes.find((n) => n.id === edge.target);
    if (target) chips.push({ name: target.name, nodeType: target.type });
  }
  return chips;
}

// ---- Route row -----------------------------------------------------------------

interface RouteRowProps {
  node: GraphNode;
  graph: Graph;
  index: number;
  onSelect: (node: GraphNode) => void;
}

function RouteRow({ node, graph, index, onSelect }: RouteRowProps) {
  const method = String(node.meta?.method ?? 'GET').toUpperCase();
  const path = String(node.meta?.path ?? node.name);
  const handler = String(node.meta?.handler ?? '');
  const downstream = resolveDownstream(graph, node.id);
  const color = methodColor(method);

  return (
    <motion.button
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.02 + 0.06, duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      onClick={() => onSelect(node)}
      className={cn(
        'glass group w-full rounded-xl px-4 py-3 text-left',
        'transition-all duration-150 hover:-translate-y-px hover:bg-white/[0.06]',
        'focus:outline-none focus-visible:ring-1 focus-visible:ring-white/20',
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {/* Method badge */}
        <span
          className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tabular-nums"
          style={{ background: `${color}1e`, color, border: `1px solid ${color}40` }}
        >
          {method}
        </span>

        {/* Path */}
        <span className="flex-1 truncate font-mono text-[12px] text-fg">{path}</span>

        {/* Handler (faint) */}
        {handler && (
          <span className="hidden truncate font-mono text-[10px] text-faint sm:block">
            {handler}
          </span>
        )}

        {/* Downstream chips */}
        {downstream.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-mono text-[9px] text-faint">→</span>
            {downstream.map((chip) => {
              const kind = NODE_KIND[chip.nodeType as keyof typeof NODE_KIND];
              const chipColor = kind?.color ?? '#94a3b8';
              return (
                <span
                  key={chip.name}
                  className="rounded-md px-1.5 py-0.5 font-mono text-[9px]"
                  style={{
                    background: `${chipColor}18`,
                    color: chipColor,
                    border: `1px solid ${chipColor}30`,
                  }}
                >
                  {chip.name}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* File + line on its own row */}
      {node.file && (
        <p className="mt-1 truncate font-mono text-[9px] text-faint">
          {node.file}
          {node.line ? `:${node.line}` : ''}
        </p>
      )}
    </motion.button>
  );
}

// ---- Screen row ----------------------------------------------------------------

interface ScreenRowProps {
  screen: Screen;
  index: number;
}

function ScreenRow({ screen, index }: ScreenRowProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.02 + 0.06, duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="glass flex items-center gap-3 rounded-xl px-4 py-3"
    >
      <span
        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg"
        style={{ background: '#a78bfa18', color: '#a78bfa' }}
      >
        <Layout size={13} strokeWidth={2} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-[12px] text-fg">{screen.path}</p>
        <p className="truncate font-mono text-[9px] text-faint">{screen.file}</p>
      </div>
    </motion.div>
  );
}

// ---- Group header --------------------------------------------------------------

function GroupHeader({ label, count }: { label: string; count: number }) {
  return (
    <div className="flex items-baseline gap-2 px-1 pb-1 pt-3">
      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
        /{label}
      </span>
      <span className="font-mono text-[9px] text-faint/60">{count}</span>
    </div>
  );
}

// ---- Section header ------------------------------------------------------------

function SectionHeader({
  icon,
  title,
  count,
  color,
}: {
  icon: React.ReactNode;
  title: string;
  count: number;
  color: string;
}) {
  return (
    <div className="flex items-center gap-2.5 py-2">
      <span
        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg"
        style={{ background: `${color}1a`, color }}
      >
        {icon}
      </span>
      <h3 className="font-display text-[13px] font-semibold text-fg">{title}</h3>
      <span
        className="rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums"
        style={{ background: `${color}18`, color, border: `1px solid ${color}30` }}
      >
        {count}
      </span>
    </div>
  );
}

// ---- Main component ------------------------------------------------------------

export function ApiScreensView({ graph, onSelect }: ApiScreensViewProps) {
  const routes = graph.nodes.filter((n) => n.type === 'route');
  const screens = graph.screens ?? [];

  // Group routes by first meaningful path segment
  const routeGroups = groupBy(routes, (node) =>
    groupKey(String(node.meta?.path ?? node.name)),
  );

  // Group screens by first meaningful path segment
  const screenGroups = groupBy(screens, (s) => groupKey(s.path));

  // Compute running index for stagger across all route rows
  let routeGlobalIdx = 0;
  const routeGroupEntries = [...routeGroups.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  );

  let screenGlobalIdx = 0;
  const screenGroupEntries = [...screenGroups.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* View header */}
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
          style={{ background: '#34d39918', color: '#34d399' }}
        >
          <Globe size={17} strokeWidth={2} />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold leading-none text-fg">
            API &amp; Screens
          </h2>
          <p className="mt-0.5 font-mono text-[10px] text-faint">
            L2b · endpoints + pages
          </p>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto px-5 pb-5">

        {/* ---- API section ---- */}
        <SectionHeader
          icon={<Globe size={13} strokeWidth={2} />}
          title="API Endpoints"
          count={routes.length}
          color="#34d399"
        />

        {routes.length === 0 ? (
          <p className="font-mono text-xs text-faint">No route nodes found.</p>
        ) : (
          routeGroupEntries.map(([group, groupRoutes]) => {
            const startIdx = routeGlobalIdx;
            routeGlobalIdx += groupRoutes.length;
            return (
              <div key={group}>
                <GroupHeader label={group} count={groupRoutes.length} />
                <div className="flex flex-col gap-1.5">
                  {groupRoutes.map((node, i) => (
                    <RouteRow
                      key={node.id}
                      node={node}
                      graph={graph}
                      index={startIdx + i}
                      onSelect={onSelect}
                    />
                  ))}
                </div>
              </div>
            );
          })
        )}

        {/* ---- Divider ---- */}
        <div className="my-5 border-t border-line" />

        {/* ---- Screens section ---- */}
        <SectionHeader
          icon={<Layout size={13} strokeWidth={2} />}
          title="Screens"
          count={screens.length}
          color="#a78bfa"
        />

        {screens.length === 0 ? (
          <p className="font-mono text-xs text-faint/70 leading-relaxed">
            No screens detected — Next.js pages only (other frameworks coming).
          </p>
        ) : (
          screenGroupEntries.map(([group, groupScreens]) => {
            const startIdx = screenGlobalIdx;
            screenGlobalIdx += groupScreens.length;
            return (
              <div key={group}>
                <GroupHeader label={group} count={groupScreens.length} />
                <div className="flex flex-col gap-1.5">
                  {groupScreens.map((screen, i) => (
                    <ScreenRow
                      key={screen.path}
                      screen={screen}
                      index={startIdx + i}
                    />
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
