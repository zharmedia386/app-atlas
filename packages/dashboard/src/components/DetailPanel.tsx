import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, FileCode2, ArrowRightLeft } from 'lucide-react';
import type { GraphNode, SourceSnippet } from '../types';
import { fetchSource } from '../api';
import { NODE_KIND } from '../lib/nodeMeta';

export function DetailPanel({
  node,
  onClose,
}: {
  node: GraphNode | null;
  onClose: () => void;
}) {
  const [src, setSrc] = useState<SourceSnippet | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setSrc(null);
    if (node?.file && node.line) {
      setLoading(true);
      fetchSource(node.file, node.line)
        .then(setSrc)
        .catch(() => setSrc(null))
        .finally(() => setLoading(false));
    }
  }, [node]);

  return (
    <AnimatePresence>
      {node && (
        <>
          {/* backdrop: dims + blurs the canvas so the panel holds focus */}
          <motion.div
            key="detail-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 z-10 bg-ink/55 backdrop-blur-[2px]"
          />
          <motion.aside
            key={node.id}
            initial={{ x: 440, opacity: 0.4 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 440, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            className="absolute right-3 top-3 bottom-3 z-20 flex w-[420px] flex-col overflow-hidden rounded-2xl border border-line-strong bg-ink-2/98 shadow-2xl backdrop-blur-xl"
          >
            <PanelBody node={node} src={src} loading={loading} onClose={onClose} />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function PanelBody({
  node,
  src,
  loading,
  onClose,
}: {
  node: GraphNode;
  src: SourceSnippet | null;
  loading: boolean;
  onClose: () => void;
}) {
  const { color, label, Icon } = NODE_KIND[node.type];
  const meta = node.meta ?? {};

  return (
    <>
      <header className="flex items-start gap-3 border-b border-line p-4">
        <span
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
          style={{ background: `${color}1a`, color }}
        >
          <Icon size={18} strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <div
            className="font-mono text-[10px] uppercase tracking-[0.16em]"
            style={{ color }}
          >
            {label}
          </div>
          <h2 className="truncate font-display text-lg font-semibold text-fg">
            {node.name}
          </h2>
        </div>
        <button
          onClick={onClose}
          className="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-white/5 hover:text-fg"
          aria-label="Close"
        >
          <X size={16} />
        </button>
      </header>

      <div className="flex-1 space-y-4 overflow-auto p-4">
        {node.file && (
          <Row icon={<FileCode2 size={13} />} label="Source">
            <span className="font-mono text-xs text-fg">
              {node.file}
              {node.line ? <span className="text-faint">:{node.line}</span> : null}
            </span>
          </Row>
        )}

        {Object.keys(meta).length > 0 && (
          <Row icon={<ArrowRightLeft size={13} />} label="Metadata">
            <div className="space-y-1">
              {Object.entries(meta).map(([k, v]) => (
                <div key={k} className="flex gap-2 font-mono text-[11px]">
                  <span className="text-faint">{k}</span>
                  <span className="text-fg">{String(v)}</span>
                </div>
              ))}
            </div>
          </Row>
        )}

        <div>
          <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
            Preview
          </div>
          <div className="overflow-hidden rounded-xl border border-line bg-[#06070a]">
            {loading && (
              <div className="p-4 font-mono text-xs text-faint">Loading source…</div>
            )}
            {!loading && src && (
              <pre className="overflow-auto p-4 font-mono text-[11.5px] leading-relaxed text-[#cdd3e1]">
                {src.snippet.split('\n').map((ln, i) => (
                  <div key={i} className="flex">
                    <span className="mr-4 w-6 shrink-0 select-none text-right text-faint">
                      {src.from + i}
                    </span>
                    <span className="whitespace-pre">{ln || ' '}</span>
                  </div>
                ))}
              </pre>
            )}
            {!loading && !src && (
              <div className="p-4 font-mono text-xs text-faint">
                No source preview available.
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function Row({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
        {icon}
        {label}
      </div>
      {children}
    </div>
  );
}
