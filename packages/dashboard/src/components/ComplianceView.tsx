import { motion } from 'motion/react';
import { ShieldCheck, ShieldOff } from 'lucide-react';
import type { Graph, ArchViolation } from '../types';

interface ComplianceViewProps {
  graph: Graph;
}

// ---- Violation card ---------------------------------------------------------

function ViolationCard({ violation, index }: { violation: ArchViolation; index: number }) {
  const accent = '#f87171';

  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.03 * index, duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="glass rounded-xl px-4 py-3"
    >
      {/* file paths: from → to */}
      <p className="truncate font-mono text-[11px] leading-snug text-fg">
        {violation.from}
        <span className="mx-1.5 text-faint">→</span>
        {violation.to}
      </p>

      {/* layer chips + message */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <LayerChip label={violation.fromLayer} />
        <span className="font-mono text-[9px] text-faint">→</span>
        <LayerChip label={violation.toLayer} accent={accent} />

        <span className="ml-auto font-mono text-[10px] text-muted">
          {violation.message ?? violation.rule}
        </span>
      </div>
    </motion.div>
  );
}

function LayerChip({ label, accent = '#94a3b8' }: { label: string; accent?: string }) {
  return (
    <span
      className="rounded-md px-1.5 py-0.5 font-mono text-[9px]"
      style={{
        background: `${accent}1a`,
        color: accent,
        border: `1px solid ${accent}30`,
      }}
    >
      {label}
    </span>
  );
}

// ---- Section header (mirrors HealthView pattern) ----------------------------

function ViewHeader({ violationCount }: { violationCount: number | undefined }) {
  const hasViolations = violationCount !== undefined && violationCount > 0;
  const iconColor = hasViolations ? '#f87171' : '#34d399';

  return (
    <div className="flex items-center gap-3 border-b border-line px-5 py-4">
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
        style={{ background: `${iconColor}1a`, color: iconColor }}
      >
        <ShieldCheck size={17} strokeWidth={2} />
      </span>
      <div className="flex-1">
        <h2 className="font-display text-base font-semibold leading-none text-fg">Compliance</h2>
        <p className="mt-0.5 font-mono text-[10px] text-faint">Architecture rules</p>
      </div>

      {hasViolations && (
        <span
          className="rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
          style={{
            background: '#f871711a',
            color: '#f87171',
            border: '1px solid #f8717140',
          }}
        >
          {violationCount} violation{violationCount === 1 ? '' : 's'}
        </span>
      )}
    </div>
  );
}

// ---- Main component ---------------------------------------------------------

export function ComplianceView({ graph }: ComplianceViewProps) {
  const violations = graph.violations;

  // State 1: no architecture rules configured
  if (violations === undefined) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <ViewHeader violationCount={undefined} />

        <div className="flex flex-1 items-center justify-center">
          <div className="glass flex flex-col items-center gap-3 rounded-2xl px-10 py-8 text-center">
            <ShieldOff size={28} className="text-faint" />
            <div>
              <div className="font-display text-sm font-medium text-fg">
                No architecture rules configured
              </div>
              <div className="mt-1 font-mono text-xs text-faint">
                Set{' '}
                <span className="text-route">architecture.layers</span> +{' '}
                <span className="text-route">rules</span> in{' '}
                <span className="text-route">appatlas.config</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // State 2: rules configured but no violations
  if (violations.length === 0) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <ViewHeader violationCount={0} />

        <div className="flex flex-1 items-center justify-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="glass flex flex-col items-center gap-3 rounded-2xl px-10 py-8 text-center"
          >
            <ShieldCheck size={28} style={{ color: '#34d399' }} />
            <div>
              <div className="font-display text-sm font-medium text-fg">
                All architecture rules pass
              </div>
              <div className="mt-1 font-mono text-xs text-faint">
                No layer violations detected.
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // State 3: violations found — render list
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <ViewHeader violationCount={violations.length} />

      <div className="flex-1 overflow-y-auto p-5">
        <div className="flex flex-col gap-1.5">
          {violations.map((v, i) => (
            <ViolationCard
              key={`${v.from}:${v.to}:${i}`}
              violation={v}
              index={i}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
