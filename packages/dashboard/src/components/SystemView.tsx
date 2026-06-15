import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Layers, Terminal } from 'lucide-react';
import type {
  Graph,
  InsightsResponse,
  L1SystemData,
  L1SystemDataV2,
  L1SystemDataV1,
  L1ComponentKind,
  StoredInsight,
} from '../types';
import { isL1V2 } from '../types';
import { fetchInsights } from '../api';
import { MermaidDiagram } from './MermaidDiagram';
import { cn } from '../lib/utils';

interface SystemViewProps {
  graph: Graph;
}

// ---- Kind color map -----------------------------------------------------------

const KIND_COLORS: Record<L1ComponentKind, string> = {
  frontend: '#38bdf8',
  backend:  '#a78bfa',
  api:      '#818cf8',
  database: '#fbbf24',
  cache:    '#f87171',
  storage:  '#34d399',
  auth:     '#f472b6',
  realtime: '#22d3ee',
  queue:    '#fb923c',
  external: '#94a3b8',
  other:    '#868c9e',
};

// ---- Mermaid builder ----------------------------------------------------------

/** Sanitize a string for use as a Mermaid node ID */
function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_]/g, '_');
}

/** Escape a string for use inside a Mermaid label (double-quoted) */
function escapeLabel(raw: string): string {
  return raw.replace(/"/g, "'");
}

function buildMermaid(data: L1SystemDataV2): string {
  const lines: string[] = ['flowchart TD'];

  // classDef per kind
  const kindsPresent = new Set(data.components.map((c) => c.kind));
  for (const kind of kindsPresent) {
    const hex = KIND_COLORS[kind];
    lines.push(
      `  classDef ${kind} fill:${hex}22,stroke:${hex},color:${hex},rx:8`,
    );
  }

  // Nodes
  for (const comp of data.components) {
    const id = sanitizeId(comp.id);
    const namePart = escapeLabel(comp.name);
    const techPart = comp.tech ? `\\n(${escapeLabel(comp.tech)})` : '';
    lines.push(`  ${id}["${namePart}${techPart}"]`);
  }

  // class assignments
  for (const comp of data.components) {
    lines.push(`  class ${sanitizeId(comp.id)} ${comp.kind}`);
  }

  // Edges
  for (const interaction of data.interactions) {
    const from = sanitizeId(interaction.from);
    const to = sanitizeId(interaction.to);
    if (interaction.label) {
      lines.push(`  ${from} -->|"${escapeLabel(interaction.label)}"| ${to}`);
    } else {
      lines.push(`  ${from} --> ${to}`);
    }
  }

  return lines.join('\n');
}

// ---- Legend ------------------------------------------------------------------

function KindLegend({ kinds }: { kinds: L1ComponentKind[] }) {
  if (kinds.length === 0) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {kinds.map((kind) => {
        const color = KIND_COLORS[kind];
        return (
          <span
            key={kind}
            className="rounded-md px-2 py-0.5 font-mono text-[10px] capitalize"
            style={{
              background: `${color}18`,
              color,
              border: `1px solid ${color}35`,
            }}
          >
            {kind}
          </span>
        );
      })}
    </div>
  );
}

// ---- Outdated format notice --------------------------------------------------

function OutdatedFormatNotice() {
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
        Outdated System Design format — regenerate via the{' '}
        <span className="font-semibold">build_system_design</span> MCP prompt.
      </p>
    </motion.div>
  );
}

// ---- Legacy cards (v1 format) ------------------------------------------------

function ChipGroup({
  label,
  items,
  color,
}: {
  label: string;
  items: string[];
  color: string;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1.5">
      <span
        className="font-mono text-[9px] uppercase tracking-[0.16em]"
        style={{ color: `${color}99` }}
      >
        {label}
      </span>
      {items.map((item) => (
        <span
          key={item}
          className="rounded-md px-1.5 py-0.5 font-mono text-[10px]"
          style={{
            background: `${color}14`,
            color,
            border: `1px solid ${color}30`,
          }}
        >
          {item}
        </span>
      ))}
    </div>
  );
}

function LegacySystemCard({
  system,
  index,
}: {
  system: L1SystemDataV1['systems'][number];
  index: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.06 * index + 0.12, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="glass relative overflow-hidden rounded-2xl p-4"
    >
      <div
        className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-[0.07] blur-2xl"
        style={{ background: '#a78bfa' }}
      />
      <h3 className="font-display text-[15px] font-semibold leading-snug text-fg">
        {system.name}
      </h3>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">{system.description}</p>
      {(system.entryPoints.length > 0 ||
        system.subsystems.length > 0 ||
        system.dataStores.length > 0) && (
        <div className="mt-3 flex flex-col gap-2">
          <ChipGroup label="Entry points" items={system.entryPoints} color="#2dd4bf" />
          <ChipGroup label="Subsystems" items={system.subsystems} color="#a78bfa" />
          <ChipGroup label="Data stores" items={system.dataStores} color="#fbbf24" />
        </div>
      )}
    </motion.div>
  );
}

// ---- Stale banner --------------------------------------------------------------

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
        <span className="font-semibold">build_system_design</span> MCP prompt.
      </p>
    </motion.div>
  );
}

// ---- Empty state ---------------------------------------------------------------

function EmptyState() {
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
          style={{ background: '#a78bfa1a', color: '#a78bfa' }}
        >
          <Layers size={22} strokeWidth={2} />
        </span>

        <div>
          <div className="font-display text-sm font-semibold text-fg">
            No system design yet
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Run the{' '}
            <span className="font-semibold text-fg">build_system_design</span> prompt via
            the AppAtlas MCP server in Claude or Cursor.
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

// ---- View header ---------------------------------------------------------------

function ViewHeader() {
  return (
    <div className="flex items-center gap-3 border-b border-line px-5 py-4">
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
        style={{ background: '#a78bfa1a', color: '#a78bfa' }}
      >
        <Layers size={17} strokeWidth={2} />
      </span>
      <div>
        <h2 className="font-display text-base font-semibold leading-none text-fg">
          System Design
        </h2>
        <p className="mt-0.5 font-mono text-[10px] text-faint">architecture overview</p>
      </div>
    </div>
  );
}

// ---- V2 content (Mermaid flowchart) -------------------------------------------

function V2Content({ data }: { data: L1SystemDataV2 }) {
  const mermaidCode = buildMermaid(data);
  const kindsPresent = [...new Set(data.components.map((c) => c.kind))];

  return (
    <div className="flex-1 overflow-y-auto p-5">
      {/* Summary prose */}
      <motion.p
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.06, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="mb-4 max-w-2xl text-[14px] leading-relaxed text-muted"
      >
        {data.summary}
      </motion.p>

      {/* Mermaid tech-stack diagram */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        <MermaidDiagram code={mermaidCode} />
      </motion.div>

      {/* Kind legend */}
      <KindLegend kinds={kindsPresent} />

      {/* Notes footer */}
      {data.notes && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.18, duration: 0.3 }}
          className="mt-5 max-w-2xl border-t border-line pt-4 font-mono text-[11px] leading-relaxed text-faint"
        >
          {data.notes}
        </motion.p>
      )}
    </div>
  );
}

// ---- V1 (legacy) content ------------------------------------------------------

function V1Content({ data }: { data: L1SystemDataV1 }) {
  return (
    <div className="flex-1 overflow-y-auto p-5">
      <motion.p
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.06, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="mb-5 max-w-2xl text-[14px] leading-relaxed text-muted"
      >
        {data.summary}
      </motion.p>

      <div className="flex flex-col gap-3">
        {data.systems.map((system, i) => (
          <LegacySystemCard key={system.name} system={system} index={i} />
        ))}
      </div>

      {data.notes && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.1 + 0.06 * data.systems.length, duration: 0.3 }}
          className="mt-5 max-w-2xl border-t border-line pt-4 font-mono text-[11px] leading-relaxed text-faint"
        >
          {data.notes}
        </motion.p>
      )}
    </div>
  );
}

// ---- Main component ------------------------------------------------------------

export function SystemView({ graph: _graph }: SystemViewProps) {
  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    fetchInsights()
      .then(setInsights)
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  const l1 = insights?.layers['l1-system'] as StoredInsight<L1SystemData> | undefined;

  return (
    <div className={cn('flex h-full flex-col overflow-hidden')}>
      <ViewHeader />

      {/* Loading */}
      {!insights && !loadError && (
        <div className="flex flex-1 items-center justify-center">
          <span className="block h-5 w-5 animate-spin rounded-full border-2 border-route/30 border-t-route" />
        </div>
      )}

      {/* Fetch error */}
      {loadError && (
        <div className="flex flex-1 items-center justify-center">
          <div className="glass flex flex-col items-center gap-2 rounded-2xl px-8 py-6 text-center">
            <p className="font-display text-sm font-medium text-fg">Could not load insights</p>
            <p className="font-mono text-xs text-faint">{loadError}</p>
          </div>
        </div>
      )}

      {/* No insight yet */}
      {insights && !l1 && <EmptyState />}

      {/* Data present (stale or fresh) */}
      {insights && l1 && (
        <>
          {l1.stale && <StaleBanner />}

          {isL1V2(l1.data) ? (
            <V2Content data={l1.data} />
          ) : (
            <>
              <OutdatedFormatNotice />
              <V1Content data={l1.data as L1SystemDataV1} />
            </>
          )}
        </>
      )}
    </div>
  );
}
