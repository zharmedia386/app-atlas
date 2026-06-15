import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { GitBranch, Search, Terminal } from 'lucide-react';
import type { Graph, GraphNode, InsightsResponse, RouteSequence, StoredInsight } from '../types';
import type { EdgeType } from '../types';
import { fetchInsights, fetchTrace } from '../api';
import { EDGE_KIND, NODE_KIND } from '../lib/nodeMeta';
import { cn } from '../lib/utils';

// ---- L3 sequence types --------------------------------------------------------

interface L3Step {
  from: string;
  to: string;
  relation: EdgeType;
  inferred?: boolean;
  note?: string;
}

interface L3RouteSequence {
  route: string;
  steps: L3Step[];
}

interface L3SequenceData {
  sequences: L3RouteSequence[];
}

// ---- Participant dot -----------------------------------------------------------

function ParticipantDot({ node }: { node: GraphNode }) {
  const kind = NODE_KIND[node.type];
  return (
    <span
      className="inline-block h-2 w-2 shrink-0 rounded-full"
      style={{ background: kind.color }}
      title={kind.label}
    />
  );
}

// ---- Method badge -------------------------------------------------------------

function MethodBadge({ method }: { method: string }) {
  const upper = method.toUpperCase();
  const color =
    upper === 'GET'
      ? '#34d399'
      : upper === 'POST'
        ? '#fbbf24'
        : upper === 'DELETE'
          ? '#f87171'
          : upper === 'PUT' || upper === 'PATCH'
            ? '#818cf8'
            : '#94a3b8';

  return (
    <span
      className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest"
      style={{ background: `${color}18`, color, border: `1px solid ${color}35` }}
    >
      {upper}
    </span>
  );
}

// ---- Stale banner -------------------------------------------------------------

function StaleBanner() {
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="mx-5 mt-4 flex items-start gap-2.5 rounded-xl border px-4 py-3"
      style={{
        background: '#fbbf2410',
        border: '1px solid #fbbf2430',
        color: '#fbbf24',
      }}
    >
      <span className="mt-px shrink-0 text-[11px]">⚠</span>
      <p className="font-mono text-[11px] leading-relaxed">
        Outdated — graph changed since this was generated; regenerate via the{' '}
        <span className="font-semibold">build_sequences</span> MCP prompt.
      </p>
    </motion.div>
  );
}

// ---- Empty state: no route selected ------------------------------------------

function NoRouteSelected() {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="glass flex max-w-sm flex-col items-center gap-3 rounded-2xl px-8 py-8 text-center"
      >
        <span
          className="grid h-12 w-12 place-items-center rounded-2xl"
          style={{ background: '#f472b61a', color: '#f472b6' }}
        >
          <GitBranch size={22} strokeWidth={2} />
        </span>
        <div>
          <div className="font-display text-sm font-semibold text-fg">
            Select a route
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Select a route to see its sequence
          </p>
        </div>
      </motion.div>
    </div>
  );
}

// ---- Empty state: no steps for this route ------------------------------------

function NoStepsState() {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="glass flex max-w-sm flex-col items-center gap-4 rounded-2xl px-8 py-8 text-center"
      >
        <span
          className="grid h-12 w-12 place-items-center rounded-2xl"
          style={{ background: '#f472b61a', color: '#f472b6' }}
        >
          <GitBranch size={22} strokeWidth={2} />
        </span>

        <div>
          <div className="font-display text-sm font-semibold text-fg">
            No calls traced
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            No downstream calls traced — run the{' '}
            <span className="font-semibold text-fg">build_sequences</span> MCP prompt to
            infer the flow.
          </p>
        </div>

        <div
          className="flex w-full items-center gap-2 rounded-xl px-3.5 py-2.5"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
        >
          <Terminal size={12} className="shrink-0 text-faint" />
          <code className="font-mono text-[12px] text-route">appatlas mcp .</code>
        </div>

        <p className="font-mono text-[10px] leading-relaxed text-faint">
          Insights are saved to <span className="text-muted">.appatlas/insights/</span>
        </p>
      </motion.div>
    </div>
  );
}

// ---- Merged step type --------------------------------------------------------

interface MergedStep {
  from: string;
  to: string;
  relation: EdgeType;
  inferred: boolean;
  note?: string;
}

// ---- Sequence panel ----------------------------------------------------------

function SequencePanel({
  route,
  insights,
}: {
  route: GraphNode;
  insights: InsightsResponse | null;
}) {
  const [seq, setSeq] = useState<RouteSequence | null>(null);
  const [loading, setLoading] = useState(false);
  const fetchedRef = useRef<string | null>(null);

  useEffect(() => {
    if (fetchedRef.current === route.id) return;
    let cancelled = false;
    setSeq(null);
    setLoading(true);
    fetchedRef.current = null;

    async function load() {
      let result: RouteSequence | null = null;
      try {
        result = await fetchTrace(route.id);
      } catch {
        try {
          result = await fetchTrace(route.name);
        } catch {
          result = null;
        }
      }
      if (!cancelled) {
        setSeq(result);
        setLoading(false);
        fetchedRef.current = route.id;
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [route.id, route.name]);

  // Pull l3-sequence data for this route
  const l3 = insights?.layers['l3-sequence'] as
    | StoredInsight<L3SequenceData>
    | undefined;

  const l3Route = l3?.data.sequences.find((s) => s.route === route.id);

  // Build merged steps: static first, then inferred ones not already present
  const mergedSteps: MergedStep[] = [];

  const staticMessages = seq?.messages ?? [];

  // Collect all participants from static trace
  const staticParticipants = seq?.participants ?? [];

  for (const msg of staticMessages) {
    mergedSteps.push({
      from: msg.from,
      to: msg.to,
      relation: msg.relation,
      inferred: false,
    });
  }

  if (l3Route) {
    const staticKeys = new Set(
      staticMessages.map((m) => `${m.from}:${m.to}:${m.relation}`),
    );
    for (const step of l3Route.steps) {
      const key = `${step.from}:${step.to}:${step.relation}`;
      if (!staticKeys.has(key)) {
        mergedSteps.push({
          from: step.from,
          to: step.to,
          relation: step.relation,
          inferred: step.inferred === true,
          note: step.note,
        });
      }
    }
  }

  // Build a lookup of all participants (static + route itself)
  const participantMap = new Map<string, GraphNode>();
  for (const p of staticParticipants) {
    participantMap.set(p.id, p);
  }
  participantMap.set(route.id, route);

  function resolveNode(id: string): GraphNode | undefined {
    return participantMap.get(id);
  }

  const hasStatic = staticMessages.length > 0;
  const hasInferred = mergedSteps.some((s) => s.inferred);
  const hasAny = mergedSteps.length > 0;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Route info sub-header */}
      <div className="border-b border-line px-5 py-3">
        <div className="flex items-center gap-2">
          <MethodBadge
            method={
              typeof route.meta?.method === 'string' ? route.meta.method : 'GET'
            }
          />
          <span className="font-mono text-[13px] text-fg truncate">
            {typeof route.meta?.path === 'string' ? route.meta.path : route.name}
          </span>
        </div>
        {hasInferred && (
          <p className="mt-1.5 font-mono text-[10px] text-faint">
            <span
              className="inline-block rounded-sm px-1 py-0.5 font-semibold"
              style={{ background: '#fbbf2418', color: '#fbbf24', border: '1px solid #fbbf2430' }}
            >
              ~ inferred
            </span>{' '}
            steps are AI-inferred; verify before relying on them.
          </p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        {loading && (
          <div className="flex h-full items-center justify-center">
            <span className="block h-5 w-5 animate-spin rounded-full border-2 border-route/30 border-t-route" />
          </div>
        )}

        {!loading && !hasAny && (
          <NoStepsState />
        )}

        {!loading && hasAny && (
          <div className="overflow-hidden rounded-xl border border-line bg-[#06070a]">
            <div className="p-3 space-y-1">
              {/* Entry point */}
              <div className="mb-2 flex items-center gap-2 pb-2 border-b border-line/60">
                <ParticipantDot node={route} />
                <span className="font-mono text-[11px] text-fg truncate">{route.name}</span>
                <span className="ml-auto font-mono text-[9px] uppercase tracking-widest text-[#2dd4bf]/70">
                  entry
                </span>
              </div>

              {/* Message rows */}
              {mergedSteps.map((step, i) => {
                const fromNode = resolveNode(step.from);
                const toNode = resolveNode(step.to);
                const edgeColor = EDGE_KIND[step.relation]?.color ?? '#565d70';
                const isInferred = step.inferred;

                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: 0.04 * i,
                      duration: 0.25,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className={cn(
                      'flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.03]',
                      isInferred && 'opacity-80',
                    )}
                    title={step.note}
                  >
                    {/* From participant */}
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      {fromNode && <ParticipantDot node={fromNode} />}
                      <span
                        className={cn(
                          'truncate font-mono text-[10.5px]',
                          isInferred ? 'text-faint' : 'text-muted',
                        )}
                      >
                        {fromNode?.name ?? step.from}
                      </span>
                    </div>

                    {/* Arrow + relation */}
                    <div className="flex shrink-0 flex-col items-center gap-0.5">
                      <span
                        className="font-mono text-[8.5px] uppercase tracking-widest"
                        style={{ color: isInferred ? '#fbbf24' : edgeColor }}
                      >
                        {step.relation}
                        {isInferred && ' ~'}
                      </span>
                      <span
                        style={{ color: isInferred ? '#fbbf24' : edgeColor }}
                        className={cn('text-xs leading-none', isInferred && 'opacity-70')}
                      >
                        {isInferred ? '⤳' : '→'}
                      </span>
                    </div>

                    {/* To participant */}
                    <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
                      <span
                        className={cn(
                          'truncate text-right font-mono text-[10.5px]',
                          isInferred ? 'text-faint' : 'text-muted',
                        )}
                      >
                        {toNode?.name ?? step.to}
                      </span>
                      {toNode && <ParticipantDot node={toNode} />}
                    </div>
                  </motion.div>
                );
              })}

              {/* Legend for inferred if any */}
              {hasInferred && (
                <div className="mt-2 border-t border-line/60 pt-2 font-mono text-[9px] text-faint">
                  ⤳ AI-inferred · hover for rationale
                </div>
              )}
            </div>
          </div>
        )}

        {/* Source legend */}
        {!loading && hasAny && (
          <div className="mt-3 flex items-center gap-3 font-mono text-[9px] text-faint">
            {hasStatic && (
              <span className="flex items-center gap-1">
                <span className="inline-block h-1.5 w-4 rounded-full bg-[#565d70]" />
                static trace
              </span>
            )}
            {hasInferred && (
              <span className="flex items-center gap-1">
                <span className="inline-block h-1.5 w-4 rounded-full bg-[#fbbf24] opacity-70" />
                AI-inferred
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ---- View header -------------------------------------------------------------

function ViewHeader() {
  return (
    <div className="flex items-center gap-3 border-b border-line px-5 py-4">
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
        style={{ background: '#f472b61a', color: '#f472b6' }}
      >
        <GitBranch size={17} strokeWidth={2} />
      </span>
      <div>
        <h2 className="font-display text-base font-semibold leading-none text-fg">
          Flows
        </h2>
        <p className="mt-0.5 font-mono text-[10px] text-faint">L3 · request sequences</p>
      </div>
    </div>
  );
}

// ---- Main component ----------------------------------------------------------

interface FlowsViewProps {
  graph: Graph;
}

export function FlowsView({ graph }: FlowsViewProps) {
  const [selectedRoute, setSelectedRoute] = useState<GraphNode | null>(null);
  const [search, setSearch] = useState('');
  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [insightsLoaded, setInsightsLoaded] = useState(false);

  const routes = graph.nodes.filter((n) => n.type === 'route');

  const filteredRoutes = routes.filter((route) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const method = typeof route.meta?.method === 'string' ? route.meta.method.toLowerCase() : '';
    const path = typeof route.meta?.path === 'string' ? route.meta.path.toLowerCase() : '';
    const name = route.name.toLowerCase();
    return method.includes(q) || path.includes(q) || name.includes(q);
  });

  // Load insights once and cache
  useEffect(() => {
    fetchInsights()
      .then((data) => {
        setInsights(data);
        setInsightsLoaded(true);
      })
      .catch(() => {
        setInsightsLoaded(true);
      });
  }, []);

  const l3 = insights?.layers['l3-sequence'] as
    | StoredInsight<L3SequenceData>
    | undefined;

  const isStale = l3?.stale === true;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <ViewHeader />

      {isStale && <StaleBanner />}

      <div className="flex flex-1 gap-0 overflow-hidden">
        {/* Left panel: route list */}
        <div className="flex w-[220px] shrink-0 flex-col border-r border-line overflow-hidden">
          {/* Search bar */}
          <div className="border-b border-line px-3 py-2.5">
            <div className="flex items-center gap-2 rounded-lg border border-line bg-[#06070a] px-2.5 py-1.5">
              <Search size={11} className="shrink-0 text-faint" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter routes…"
                className="flex-1 bg-transparent font-mono text-[11px] text-fg placeholder-faint focus:outline-none"
                spellCheck={false}
              />
            </div>
          </div>

          {/* Route list */}
          <div className="flex-1 overflow-y-auto py-1">
            {filteredRoutes.length === 0 && (
              <div className="px-4 py-6 text-center font-mono text-[11px] text-faint">
                No routes match
              </div>
            )}

            {filteredRoutes.map((route, i) => {
              const isActive = selectedRoute?.id === route.id;
              const method =
                typeof route.meta?.method === 'string' ? route.meta.method : 'GET';
              const path =
                typeof route.meta?.path === 'string' ? route.meta.path : route.name;

              return (
                <motion.button
                  key={route.id}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.03 * i, duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  onClick={() => setSelectedRoute(route)}
                  className={cn(
                    'group relative flex w-full items-start gap-2 px-3 py-2 text-left transition-colors',
                    isActive
                      ? 'bg-white/[0.07] text-fg'
                      : 'text-muted hover:bg-white/[0.04] hover:text-fg',
                  )}
                >
                  {isActive && (
                    <span
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
                      style={{ background: '#f472b6', boxShadow: '0 0 8px #f472b688' }}
                    />
                  )}
                  <MethodBadge method={method} />
                  <span className="flex-1 truncate font-mono text-[11px] leading-tight pt-px">
                    {path}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Right panel: sequence viewer */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {!selectedRoute ? (
            <NoRouteSelected />
          ) : !insightsLoaded ? (
            <div className="flex flex-1 items-center justify-center">
              <span className="block h-5 w-5 animate-spin rounded-full border-2 border-route/30 border-t-route" />
            </div>
          ) : (
            <SequencePanel key={selectedRoute.id} route={selectedRoute} insights={insights} />
          )}
        </div>
      </div>
    </div>
  );
}
