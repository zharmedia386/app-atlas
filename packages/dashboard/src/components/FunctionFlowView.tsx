import { useState } from 'react';
import { motion } from 'motion/react';
import { Workflow, Search, Copy, Check } from 'lucide-react';
import type { Graph, GraphNode, NodeType } from '../types';
import { fetchFlow } from '../api';
import { MermaidDiagram } from './MermaidDiagram';
import { NODE_KIND } from '../lib/nodeMeta';
import { cn } from '../lib/utils';

// Node types that bear function implementations we can flowchart
const FLOW_TYPES = new Set<NodeType>(['controller', 'service', 'route', 'worker']);

// ---- TypeDot -----------------------------------------------------------------

function TypeDot({ type }: { type: NodeType }) {
  const { color } = NODE_KIND[type];
  return (
    <span
      className="inline-block h-2 w-2 shrink-0 rounded-full"
      style={{ background: color }}
      title={type}
    />
  );
}

// ---- Empty: nothing selected -------------------------------------------------

function NoFunctionSelected() {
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
          style={{ background: '#818cf81a', color: '#818cf8' }}
        >
          <Workflow size={22} strokeWidth={2} />
        </span>
        <div>
          <div className="font-display text-sm font-semibold text-fg">
            Select a function
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Select a function to see its control-flow
          </p>
        </div>
      </motion.div>
    </div>
  );
}

// ---- Flow panel (right side) -------------------------------------------------

interface FlowPanelState {
  status: 'loading' | 'ok' | 'error' | 'empty';
  name: string;
  mermaid: string;
  errorMsg: string;
}

function FlowPanel({ node }: { node: GraphNode }) {
  const [state, setState] = useState<FlowPanelState>({
    status: 'loading',
    name: '',
    mermaid: '',
    errorMsg: '',
  });
  const [copyState, setCopyState] = useState<'idle' | 'copied'>('idle');

  // Fetch on mount / node change — use a key on the parent instead
  useState(() => {
    let cancelled = false;
    setState({ status: 'loading', name: '', mermaid: '', errorMsg: '' });

    async function load() {
      try {
        if (!node.file || node.line == null) {
          if (!cancelled) setState({ status: 'empty', name: node.name, mermaid: '', errorMsg: '' });
          return;
        }
        const result = await fetchFlow(node.file, node.line);
        if (!cancelled) {
          setState({ status: 'ok', name: result.name, mermaid: result.mermaid, errorMsg: '' });
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'flow fetch failed';
          // Treat "no flow" or "framework-generated" errors as empty rather than hard errors
          if (msg.toLowerCase().includes('no flow') || msg.toLowerCase().includes('not found')) {
            setState({ status: 'empty', name: node.name, mermaid: '', errorMsg: '' });
          } else {
            setState({ status: 'error', name: node.name, mermaid: '', errorMsg: msg });
          }
        }
      }
    }

    void load();
    return () => { cancelled = true; };
  });

  async function copyMermaid() {
    if (!state.mermaid) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(state.mermaid);
      } else {
        const ta = document.createElement('textarea');
        ta.value = state.mermaid;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 1500);
    } catch {
      // silently fail
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Sub-header */}
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <TypeDot type={node.type} />
          <span className="truncate font-mono text-[13px] text-fg">
            {state.name || node.name}
          </span>
          {node.file && (
            <span className="hidden truncate font-mono text-[10px] text-faint sm:block">
              {node.file}
              {node.line != null ? `:${node.line}` : ''}
            </span>
          )}
        </div>

        {state.status === 'ok' && (
          <button
            onClick={copyMermaid}
            className="glass flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-muted transition-colors hover:text-fg shrink-0 ml-2"
            title="Copy Mermaid source"
          >
            {copyState === 'copied' ? (
              <Check size={11} strokeWidth={2} className="text-[#34d399]" />
            ) : (
              <Copy size={11} strokeWidth={2} />
            )}
            {copyState === 'copied' ? 'Copied!' : 'Copy Mermaid'}
          </button>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-5">
        {state.status === 'loading' && (
          <div className="flex h-full items-center justify-center">
            <span className="block h-5 w-5 animate-spin rounded-full border-2 border-route/30 border-t-route" />
          </div>
        )}

        {state.status === 'empty' && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="glass flex flex-col items-center gap-3 rounded-2xl px-8 py-8 text-center mx-auto max-w-sm mt-8"
          >
            <Workflow size={20} strokeWidth={2} className="text-faint" />
            <p className="font-mono text-[12px] leading-relaxed text-muted">
              No function flow available — the handler may be framework-generated.
            </p>
          </motion.div>
        )}

        {state.status === 'error' && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-xl border border-[#f87171]/30 bg-[#f87171]/[0.06] px-4 py-3 font-mono text-[12px] text-[#f87171]"
          >
            {state.errorMsg || 'Failed to load function flow.'}
          </motion.div>
        )}

        {state.status === 'ok' && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <MermaidDiagram code={state.mermaid} />
          </motion.div>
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
        style={{ background: '#818cf81a', color: '#818cf8' }}
      >
        <Workflow size={17} strokeWidth={2} />
      </span>
      <div>
        <h2 className="font-display text-base font-semibold leading-none text-fg">
          Function Flow
        </h2>
        <p className="mt-0.5 font-mono text-[10px] text-faint">L5 · method flowcharts</p>
      </div>
    </div>
  );
}

// ---- Main component ----------------------------------------------------------

interface FunctionFlowViewProps {
  graph: Graph;
}

export function FunctionFlowView({ graph }: FunctionFlowViewProps) {
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [search, setSearch] = useState('');

  // Function-bearing nodes: must have file + line + type in FLOW_TYPES
  const funcNodes = graph.nodes.filter(
    (n) => FLOW_TYPES.has(n.type) && n.file != null && n.line != null,
  );

  const filtered = funcNodes.filter((n) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      n.name.toLowerCase().includes(q) ||
      n.type.toLowerCase().includes(q) ||
      (n.file ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <ViewHeader />

      <div className="flex flex-1 gap-0 overflow-hidden">
        {/* Left panel: function list */}
        <div className="flex w-[240px] shrink-0 flex-col border-r border-line overflow-hidden">
          {/* Search bar */}
          <div className="border-b border-line px-3 py-2.5">
            <div className="flex items-center gap-2 rounded-lg border border-line bg-[#06070a] px-2.5 py-1.5">
              <Search size={11} className="shrink-0 text-faint" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter functions…"
                className="flex-1 bg-transparent font-mono text-[11px] text-fg placeholder-faint focus:outline-none"
                spellCheck={false}
              />
            </div>
          </div>

          {/* Function list */}
          <div className="flex-1 overflow-y-auto py-1">
            {filtered.length === 0 && (
              <div className="px-4 py-6 text-center font-mono text-[11px] text-faint">
                {funcNodes.length === 0 ? 'No function nodes found' : 'No matches'}
              </div>
            )}

            {filtered.map((node, i) => {
              const isActive = selectedNode?.id === node.id;
              const { color } = NODE_KIND[node.type];

              return (
                <motion.button
                  key={node.id}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.02 * i, duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  onClick={() => setSelectedNode(node)}
                  className={cn(
                    'group relative flex w-full flex-col gap-0.5 px-3 py-2 text-left transition-colors',
                    isActive
                      ? 'bg-white/[0.07] text-fg'
                      : 'text-muted hover:bg-white/[0.04] hover:text-fg',
                  )}
                >
                  {isActive && (
                    <span
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
                      style={{ background: color, boxShadow: `0 0 8px ${color}88` }}
                    />
                  )}

                  {/* Name row */}
                  <div className="flex items-center gap-2 min-w-0">
                    <TypeDot type={node.type} />
                    <span className="truncate font-mono text-[11px] font-medium leading-tight">
                      {node.name}
                    </span>
                  </div>

                  {/* File:line */}
                  {node.file && (
                    <span className="truncate pl-4 font-mono text-[9.5px] text-faint">
                      {node.file}
                      {node.line != null ? `:${node.line}` : ''}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Right panel: flow diagram */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {selectedNode ? (
            // key forces remount (and re-fetch) on node change
            <FlowPanel key={selectedNode.id} node={selectedNode} />
          ) : (
            <NoFunctionSelected />
          )}
        </div>
      </div>
    </div>
  );
}
