import { motion } from 'motion/react';
import { Activity, Flame, FileWarning, Unlink, Repeat2, HeartPulse } from 'lucide-react';
import type { Graph, HotspotEntry, GodFileEntry, NPlusOneEntry } from '../types';
import { NODE_KIND } from '../lib/nodeMeta';
import { cn } from '../lib/utils';

interface HealthViewProps {
  graph: Graph;
}

// ---- Complexity color scale -------------------------------------------------

function complexityColor(c: number): string {
  if (c >= 20) return '#f87171'; // red
  if (c >= 15) return '#fbbf24'; // amber
  return '#a3e635';              // lime
}

// ---- Summary stat card ------------------------------------------------------

interface StatCardProps {
  label: string;
  value: number;
  index: number;
  accent?: string;
}

function StatCard({ label, value, index, accent = '#2dd4bf' }: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.04 * index + 0.08, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="glass relative overflow-hidden rounded-2xl p-4"
    >
      <div
        className="absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-[0.10] blur-xl"
        style={{ background: accent }}
      />
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">{label}</span>
      <div className="mt-2 font-display text-3xl font-semibold tabular-nums text-fg">{value}</div>
    </motion.div>
  );
}

// ---- Section header ---------------------------------------------------------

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
    <div className="mb-3 flex items-center gap-2.5">
      <span
        className="grid h-8 w-8 shrink-0 place-items-center rounded-xl"
        style={{ background: `${color}1a`, color }}
      >
        {icon}
      </span>
      <h3 className="font-display text-sm font-semibold text-fg">{title}</h3>
      <span
        className="rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums"
        style={{ background: `${color}18`, color, border: `1px solid ${color}30` }}
      >
        {count}
      </span>
    </div>
  );
}

// ---- Hotspot row ------------------------------------------------------------

function HotspotRow({ entry, index }: { entry: HotspotEntry; index: number }) {
  const color = complexityColor(entry.complexity);
  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.02 * index, duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="glass flex items-center gap-3 rounded-xl px-4 py-3"
    >
      {/* complexity badge */}
      <span
        className="shrink-0 rounded-lg px-2 py-1 font-mono text-[11px] font-semibold tabular-nums"
        style={{ background: `${color}18`, color, border: `1px solid ${color}30` }}
      >
        {entry.complexity}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium leading-snug text-fg">{entry.name}</p>
        <p className="truncate font-mono text-[10px] leading-snug text-faint">
          {entry.file}:{entry.line}
        </p>
      </div>
    </motion.div>
  );
}

// ---- God-file row -----------------------------------------------------------

function GodFileRow({ entry, index }: { entry: GodFileEntry; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.02 * index, duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="glass flex items-center gap-3 rounded-xl px-4 py-3"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-[12px] leading-snug text-fg">{entry.file}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Chip label={`${entry.loc} LOC`} color="#fbbf24" />
        <Chip label={`${entry.functions} fns`} color="#fb923c" />
      </div>
    </motion.div>
  );
}

// ---- Orphan row -------------------------------------------------------------

function OrphanRow({ nodeId, graph, index }: { nodeId: string; graph: Graph; index: number }) {
  const node = graph.nodes.find((n) => n.id === nodeId);
  const type = node?.type;
  const kindMeta = type ? NODE_KIND[type] : null;
  const color = kindMeta?.color ?? '#94a3b8';
  const displayName = node?.name ?? nodeId;

  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.02 * index, duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="glass flex items-center gap-3 rounded-xl px-4 py-3"
    >
      {/* type-colored dot */}
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ background: color, boxShadow: `0 0 6px ${color}88` }}
        title={type ?? 'unknown'}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium leading-snug text-fg">{displayName}</p>
        {node?.file && (
          <p className="truncate font-mono text-[10px] leading-snug text-faint">
            {node.file}
            {node.line ? `:${node.line}` : ''}
          </p>
        )}
      </div>
      {kindMeta && (
        <Chip label={kindMeta.label} color={color} />
      )}
    </motion.div>
  );
}

// ---- N+1 hint row -----------------------------------------------------------

function NPlusOneRow({ entry, index }: { entry: NPlusOneEntry; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.02 * index, duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="glass rounded-xl px-4 py-3"
    >
      <p className="font-mono text-[10px] text-faint">
        {entry.file}:{entry.line}
      </p>
      <p className="mt-1 truncate font-mono text-[11px] text-muted">{entry.detail}</p>
    </motion.div>
  );
}

// ---- Small chip -------------------------------------------------------------

function Chip({ label, color }: { label: string; color: string }) {
  return (
    <span
      className="rounded-md px-1.5 py-0.5 font-mono text-[9px] tabular-nums"
      style={{ background: `${color}18`, color, border: `1px solid ${color}30` }}
    >
      {label}
    </span>
  );
}

// ---- Main component ---------------------------------------------------------

export function HealthView({ graph }: HealthViewProps) {
  const health = graph.health;

  if (!health) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        {/* header */}
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
            style={{ background: '#f871711a', color: '#f87171' }}
          >
            <HeartPulse size={17} strokeWidth={2} />
          </span>
          <div>
            <h2 className="font-display text-base font-semibold leading-none text-fg">Health</h2>
            <p className="mt-0.5 font-mono text-[10px] text-faint">Code quality report</p>
          </div>
        </div>

        {/* empty state */}
        <div className="flex flex-1 items-center justify-center">
          <div className="glass flex flex-col items-center gap-3 rounded-2xl px-10 py-8 text-center">
            <Activity size={28} className="text-faint" />
            <div>
              <div className="font-display text-sm font-medium text-fg">No health data</div>
              <div className="mt-1 font-mono text-xs text-faint">
                Run <span className="text-route">appatlas scan --health</span> to generate the report.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { summary, hotspots, godFiles, orphans, nPlusOne } = health;

  const summaryCards = [
    { label: 'Files',        value: summary.fileCount,      accent: '#2dd4bf' },
    { label: 'Functions',    value: summary.functionCount,  accent: '#38bdf8' },
    { label: 'Avg Complexity', value: summary.avgComplexity, accent: '#a3e635' },
    { label: 'Max Complexity', value: summary.maxComplexity, accent: complexityColor(summary.maxComplexity) },
    { label: 'Hotspots',     value: summary.hotspotCount,   accent: '#fbbf24' },
    { label: 'God Files',    value: summary.godFileCount,   accent: '#fb923c' },
    { label: 'Orphans',      value: summary.orphanCount,    accent: '#94a3b8' },
    { label: 'N+1 Hints',    value: summary.nPlusOneCount,  accent: '#f472b6' },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* header */}
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
          style={{ background: '#f871711a', color: '#f87171' }}
        >
          <HeartPulse size={17} strokeWidth={2} />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold leading-none text-fg">Health</h2>
          <p className="mt-0.5 font-mono text-[10px] text-faint">Code quality report</p>
        </div>
      </div>

      {/* scrollable body */}
      <div className="flex-1 overflow-y-auto p-5">
        {/* Summary stats */}
        <div className="mb-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
          {summaryCards.map((card, i) => (
            <StatCard key={card.label} label={card.label} value={card.value} index={i} accent={card.accent} />
          ))}
        </div>

        {/* Hotspots */}
        {hotspots.length > 0 && (
          <section className="mb-6">
            <SectionHeader
              icon={<Flame size={15} strokeWidth={2} />}
              title="Complexity Hotspots"
              count={hotspots.length}
              color="#fbbf24"
            />
            <div className="flex flex-col gap-1.5">
              {hotspots.map((entry, i) => (
                <HotspotRow key={`${entry.file}:${entry.line}:${entry.name}`} entry={entry} index={i} />
              ))}
            </div>
          </section>
        )}

        {/* God files */}
        {godFiles.length > 0 && (
          <section className="mb-6">
            <SectionHeader
              icon={<FileWarning size={15} strokeWidth={2} />}
              title="God Files"
              count={godFiles.length}
              color="#fb923c"
            />
            <div className="flex flex-col gap-1.5">
              {godFiles.map((entry, i) => (
                <GodFileRow key={entry.file} entry={entry} index={i} />
              ))}
            </div>
          </section>
        )}

        {/* Orphans */}
        {orphans.length > 0 && (
          <section className="mb-6">
            <SectionHeader
              icon={<Unlink size={15} strokeWidth={2} />}
              title="Orphan Nodes"
              count={orphans.length}
              color="#94a3b8"
            />
            <div className="flex flex-col gap-1.5">
              {orphans.map((id, i) => (
                <OrphanRow key={id} nodeId={id} graph={graph} index={i} />
              ))}
            </div>
          </section>
        )}

        {/* N+1 hints */}
        {nPlusOne.length > 0 && (
          <section className="mb-6">
            <SectionHeader
              icon={<Repeat2 size={15} strokeWidth={2} />}
              title="N+1 Hints"
              count={nPlusOne.length}
              color="#f472b6"
            />
            <div className="flex flex-col gap-1.5">
              {nPlusOne.map((entry, i) => (
                <NPlusOneRow key={`${entry.file}:${entry.line}:${i}`} entry={entry} index={i} />
              ))}
            </div>
          </section>
        )}

        {/* All-clear state when nothing to show */}
        {hotspots.length === 0 && godFiles.length === 0 && orphans.length === 0 && nPlusOne.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <HeartPulse size={28} className="text-faint" />
            <div>
              <div className="font-display text-sm font-medium text-fg">All clear</div>
              <div className="mt-1 font-mono text-xs text-faint">No hotspots, god files, orphans, or N+1 hints detected.</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
