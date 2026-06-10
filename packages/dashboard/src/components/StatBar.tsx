import { useEffect, useState } from 'react';
import { animate, motion } from 'motion/react';
import type { Graph, NodeType } from '../types';
import { NODE_KIND } from '../lib/nodeMeta';

function Counter({ value }: { value: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const controls = animate(0, value, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setN(Math.round(v)),
    });
    return () => controls.stop();
  }, [value]);
  return <span>{n}</span>;
}

const ORDER: NodeType[] = [
  'route', 'controller', 'service', 'table', 'event', 'queue', 'worker',
  'guard', 'interceptor', 'pipe', 'middleware',
];
const CORE: NodeType[] = ['route', 'controller', 'service', 'table'];

export function StatBar({ graph }: { graph: Graph }) {
  // show only the categories that exist; always keep the core four for context
  const present = ORDER.filter((t) => graph.stats[t] > 0);
  const shown = present.length ? Array.from(new Set([...CORE, ...present])) : CORE;
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">
      {shown.map((type, i) => {
        const { label, color, Icon } = NODE_KIND[type];
        return (
          <motion.div
            key={type}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * i + 0.1, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="glass group relative overflow-hidden rounded-2xl p-4"
          >
            <div
              className="absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-[0.12] blur-xl transition-opacity group-hover:opacity-25"
              style={{ background: color }}
            />
            <div className="flex items-center gap-2">
              <Icon size={14} style={{ color }} strokeWidth={2.2} />
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                {label}S
              </span>
            </div>
            <div className="mt-2 font-display text-4xl font-semibold tabular-nums text-fg">
              <Counter value={graph.stats[type]} />
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
