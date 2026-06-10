import { useEffect, useRef, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search } from 'lucide-react';
import type { Graph, GraphNode } from '../types';
import { NODE_KIND } from '../lib/nodeMeta';
import { cn } from '../lib/utils';

interface CommandPaletteProps {
  graph: Graph | null;
  onSelect: (node: GraphNode) => void;
}

export function CommandPalette({ graph, onSelect }: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const allNodes = graph?.nodes ?? [];
  const MAX_RESULTS = 30;

  const filtered = query.trim()
    ? allNodes
        .filter((n) => n.name.toLowerCase().includes(query.toLowerCase()))
        .slice(0, MAX_RESULTS)
    : allNodes.slice(0, MAX_RESULTS);

  // Reset highlight when query changes
  useEffect(() => {
    setHighlightIndex(0);
  }, [query]);

  // Scroll highlighted item into view
  useEffect(() => {
    const item = listRef.current?.querySelector(`[data-idx="${highlightIndex}"]`) as HTMLElement | null;
    item?.scrollIntoView({ block: 'nearest' });
  }, [highlightIndex]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setHighlightIndex(0);
  }, []);

  const select = useCallback(
    (node: GraphNode) => {
      onSelect(node);
      close();
    },
    [onSelect, close],
  );

  // Global ⌘K / Ctrl+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Keyboard navigation inside palette
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      const node = filtered[highlightIndex];
      if (node) select(node);
    }
  };

  // Autofocus when opened
  useEffect(() => {
    if (open) {
      // slight delay so AnimatePresence mount resolves
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="cp-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm"
            onClick={close}
          />

          {/* Modal */}
          <motion.div
            key="cp-modal"
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed left-1/2 top-[18%] z-50 w-full max-w-[560px] -translate-x-1/2"
            onKeyDown={handleKeyDown}
          >
            <div className="glass overflow-hidden rounded-2xl shadow-2xl">
              {/* Input row */}
              <div className="flex items-center gap-3 border-b border-line px-4 py-3">
                <Search size={16} className="shrink-0 text-faint" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search nodes…"
                  className="flex-1 bg-transparent text-sm text-fg placeholder:text-faint focus:outline-none"
                />
                {query && (
                  <button
                    onClick={() => setQuery('')}
                    className="font-mono text-[10px] text-faint hover:text-fg"
                  >
                    clear
                  </button>
                )}
              </div>

              {/* Results */}
              <div ref={listRef} className="max-h-[360px] overflow-y-auto py-1.5">
                {filtered.length === 0 ? (
                  <p className="px-4 py-6 text-center font-mono text-xs text-faint">
                    No nodes match "{query}"
                  </p>
                ) : (
                  filtered.map((node, idx) => {
                    const { color, label, Icon } = NODE_KIND[node.type];
                    const isHighlighted = idx === highlightIndex;
                    return (
                      <button
                        key={node.id}
                        data-idx={idx}
                        onClick={() => select(node)}
                        onMouseEnter={() => setHighlightIndex(idx)}
                        className={cn(
                          'flex w-full items-center gap-3 px-4 py-2.5 text-left',
                          'transition-colors duration-75',
                          isHighlighted ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]',
                        )}
                      >
                        <span
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg"
                          style={{ background: `${color}1a`, color }}
                        >
                          <Icon size={14} strokeWidth={2} />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-fg">
                            {node.name}
                          </span>
                          {node.file && (
                            <span className="block truncate font-mono text-[10px] text-faint">
                              {node.file}
                            </span>
                          )}
                        </span>

                        <span
                          className="shrink-0 font-mono text-[9px] uppercase tracking-wider"
                          style={{ color }}
                        >
                          {label}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Footer hint */}
              <div className="border-t border-line px-4 py-2.5">
                <p className="font-mono text-[10px] text-faint">
                  ↑↓ navigate · ↵ select · esc close
                </p>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
