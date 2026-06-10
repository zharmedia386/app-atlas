import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Telescope, GitBranch, Clock, AlertTriangle } from 'lucide-react';
import type { Graph } from './types';
import { fetchGraph } from './api';
import { StatBar } from './components/StatBar';
import { GraphCanvas } from './components/GraphCanvas';

export function App() {
  const [graph, setGraph] = useState<Graph | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchGraph().then(setGraph).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <div className="atlas-bg" />
      <div className="atlas-grid" />
      <div className="atlas-grain" />

      <div className="relative z-10 flex h-full flex-col">
        <Header graph={graph} />

        {error && (
          <CenterMsg icon={<AlertTriangle size={20} />} title="Could not load graph" detail={error} />
        )}
        {!error && !graph && (
          <CenterMsg loading title="Scanning the atlas" detail="Loading graph.json…" />
        )}

        {graph && (
          <>
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="px-5 pb-4"
            >
              <StatBar graph={graph} />
            </motion.div>
            <motion.main
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25, duration: 0.6 }}
              className="glass relative mx-5 mb-5 flex-1 overflow-hidden rounded-3xl"
            >
              <GraphCanvas graph={graph} />
            </motion.main>
          </>
        )}
      </div>
    </div>
  );
}

function Header({ graph }: { graph: Graph | null }) {
  const root = graph?.root?.split('/').slice(-2).join('/');
  const scanned =
    graph?.generatedAt && graph.generatedAt !== new Date(0).toISOString()
      ? new Date(graph.generatedAt).toLocaleString()
      : null;

  return (
    <motion.header
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="flex items-center justify-between px-5 py-4"
    >
      <div className="flex items-center gap-3">
        <span
          className="grid h-10 w-10 place-items-center rounded-xl text-route"
          style={{ background: 'rgba(45,212,191,0.12)', boxShadow: '0 0 24px rgba(45,212,191,0.25)' }}
        >
          <Telescope size={20} strokeWidth={2} />
        </span>
        <div>
          <h1 className="font-display text-xl font-semibold leading-none text-fg">
            App<span className="text-route">Atlas</span>
          </h1>
          <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.22em] text-faint">
            Architecture Observatory
          </p>
        </div>
      </div>

      {graph && (
        <div className="hidden items-center gap-5 font-mono text-[11px] text-muted md:flex">
          {root && (
            <span className="flex items-center gap-1.5">
              <GitBranch size={12} className="text-faint" /> {root}
            </span>
          )}
          <span>
            <span className="text-fg">{graph.nodes.length}</span> nodes ·{' '}
            <span className="text-fg">{graph.edges.length}</span> edges
          </span>
          {scanned && (
            <span className="flex items-center gap-1.5 text-faint">
              <Clock size={12} /> {scanned}
            </span>
          )}
        </div>
      )}
    </motion.header>
  );
}

function CenterMsg({
  icon,
  title,
  detail,
  loading,
}: {
  icon?: React.ReactNode;
  title: string;
  detail: string;
  loading?: boolean;
}) {
  return (
    <div className="flex flex-1 items-center justify-center">
      <div className="glass flex flex-col items-center gap-3 rounded-2xl px-10 py-8 text-center">
        <span className="text-route">
          {loading ? (
            <span className="block h-5 w-5 animate-spin rounded-full border-2 border-route/30 border-t-route" />
          ) : (
            icon
          )}
        </span>
        <div>
          <div className="font-display text-base font-medium text-fg">{title}</div>
          <div className="mt-1 font-mono text-xs text-faint">{detail}</div>
        </div>
      </div>
    </div>
  );
}
