import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, FileCode2, ArrowRightLeft, Copy, ArrowRight, GitBranch, Send, Crosshair } from 'lucide-react';
import type { GraphNode, NodeType, RouteSequence, SourceSnippet } from '../types';
import { fetchFlow, fetchSequenceMermaid, fetchSource, fetchTrace, sendRequest } from '../api';
import type { ProxyResponse } from '../api';
import { EDGE_KIND, NODE_KIND } from '../lib/nodeMeta';
import { cn } from '../lib/utils';
import { MermaidDiagram } from './MermaidDiagram';

export function DetailPanel({
  node,
  onClose,
  onFocus,
}: {
  node: GraphNode | null;
  onClose: () => void;
  onFocus: (id: string) => void;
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
            <PanelBody node={node} src={src} loading={loading} onClose={onClose} onFocus={onFocus} />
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
  onFocus,
}: {
  node: GraphNode;
  src: SourceSnippet | null;
  loading: boolean;
  onClose: () => void;
  onFocus: (id: string) => void;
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
        {/* Focus subgraph button */}
        <button
          onClick={() => onFocus(node.id)}
          className="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-white/5 hover:text-fg"
          aria-label="Focus subgraph"
          title="Focus subgraph"
        >
          <Crosshair size={15} />
        </button>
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

        {node.type === 'route' && <SequenceSection nodeId={node.id} nodeName={node.name} />}

        {node.type === 'route' && (
          <ApiTestSection
            method={typeof meta.method === 'string' ? meta.method : 'GET'}
            path={typeof meta.path === 'string' ? meta.path : '/'}
          />
        )}

        {isFlowNode(node.type) && node.file && node.line && (
          <FlowSection file={node.file} line={node.line} />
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

// ---------------------------------------------------------------------------
// API Test section — only rendered for route nodes
// ---------------------------------------------------------------------------

const BASE_URL_KEY = 'appatlas.baseUrl';

function statusColor(status?: number): string {
  if (!status) return '#f87171';
  if (status >= 200 && status < 300) return '#34d399';
  if (status >= 400 && status < 500) return '#fbbf24';
  return '#f87171';
}

function prettyBody(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function ApiTestSection({ method, path: initialPath }: { method: string; path: string }) {
  const [baseUrl, setBaseUrl] = useState<string>(
    () => localStorage.getItem(BASE_URL_KEY) ?? 'http://localhost:3000',
  );
  const [path, setPath] = useState(initialPath);
  const [headersText, setHeadersText] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [response, setResponse] = useState<ProxyResponse | null>(null);
  const [sending, setSending] = useState(false);
  const [headersHint, setHeadersHint] = useState<string | null>(null);

  const showBody = method !== 'GET' && method !== 'HEAD';

  function handleBaseUrlChange(val: string) {
    setBaseUrl(val);
    localStorage.setItem(BASE_URL_KEY, val);
  }

  async function handleSend() {
    setHeadersHint(null);
    setSending(true);
    setResponse(null);

    let parsedHeaders: Record<string, string> | undefined;
    if (headersText.trim()) {
      try {
        parsedHeaders = JSON.parse(headersText) as Record<string, string>;
      } catch {
        setHeadersHint('Invalid JSON — headers ignored');
      }
    }

    const url = baseUrl.replace(/\/+$/, '') + path;
    try {
      const result = await sendRequest({
        method: method.toUpperCase(),
        url,
        headers: parsedHeaders,
        body: showBody && bodyText.trim() ? bodyText : undefined,
      });
      setResponse(result);
    } catch (err: unknown) {
      setResponse({ error: err instanceof Error ? err.message : String(err) });
    } finally {
      setSending(false);
    }
  }

  const inputCls = 'w-full rounded-lg border border-line bg-[#06070a] px-3 py-1.5 font-mono text-[11px] text-fg placeholder-faint focus:outline-none focus:border-[#4f8ef7]/60 transition-colors';
  const labelCls = 'font-mono text-[9px] uppercase tracking-[0.16em] text-faint mb-1';

  return (
    <div>
      {/* Section header */}
      <div className="mb-3 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
        <Send size={13} />
        API Test
      </div>

      <div className="space-y-2">
        {/* Base URL */}
        <div>
          <div className={labelCls}>Base URL</div>
          <input
            className={inputCls}
            value={baseUrl}
            onChange={(e) => handleBaseUrlChange(e.target.value)}
            placeholder="http://localhost:3000"
            spellCheck={false}
          />
        </div>

        {/* Method + Path row */}
        <div className="flex gap-2">
          <div
            className="shrink-0 self-end rounded-lg border border-line bg-[#06070a] px-3 py-1.5 font-mono text-[11px] font-semibold"
            style={{ color: method === 'GET' ? '#34d399' : method === 'POST' ? '#fbbf24' : method === 'DELETE' ? '#f87171' : '#818cf8' }}
          >
            {method.toUpperCase()}
          </div>
          <div className="flex-1">
            <div className={labelCls}>Path</div>
            <input
              className={inputCls}
              value={path}
              onChange={(e) => setPath(e.target.value)}
              placeholder="/resource/:id"
              spellCheck={false}
            />
          </div>
        </div>

        {/* Headers */}
        <div>
          <div className={labelCls}>Headers (JSON)</div>
          <textarea
            className={cn(inputCls, 'resize-none')}
            rows={2}
            value={headersText}
            onChange={(e) => setHeadersText(e.target.value)}
            placeholder='{"Authorization": "Bearer token"}'
            spellCheck={false}
          />
          {headersHint && (
            <div className="mt-0.5 font-mono text-[9px] text-[#fbbf24]">{headersHint}</div>
          )}
        </div>

        {/* Body — only for non-GET/HEAD */}
        {showBody && (
          <div>
            <div className={labelCls}>Body</div>
            <textarea
              className={cn(inputCls, 'resize-none')}
              rows={3}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder='{"key": "value"}'
              spellCheck={false}
            />
          </div>
        )}

        {/* Send button */}
        <button
          onClick={() => void handleSend()}
          disabled={sending}
          className={cn(
            'flex w-full items-center justify-center gap-2 rounded-lg border border-[#4f8ef7]/30 bg-[#4f8ef7]/10 px-3 py-2 font-mono text-[11px] font-semibold text-[#4f8ef7] transition-colors',
            sending ? 'cursor-not-allowed opacity-50' : 'hover:bg-[#4f8ef7]/20',
          )}
        >
          <Send size={11} strokeWidth={2} />
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>

      {/* Response area */}
      {response && (
        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-[#06070a]">
          {response.error ? (
            <div className="p-3">
              <div className="font-mono text-[10px] uppercase tracking-widest text-[#f87171]">Error</div>
              <div className="mt-1 font-mono text-[11px] text-[#f87171]">{response.error}</div>
              {response.timeMs != null && (
                <div className="mt-1 font-mono text-[9px] text-faint">{response.timeMs}ms</div>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 border-b border-line/60 px-3 py-2">
                <span
                  className="font-mono text-[13px] font-bold"
                  style={{ color: statusColor(response.status) }}
                >
                  {response.status}
                </span>
                <span className="font-mono text-[10px] text-muted">{response.statusText}</span>
                {response.timeMs != null && (
                  <span className="ml-auto font-mono text-[9px] text-faint">{response.timeMs}ms</span>
                )}
              </div>
              {response.body != null && (
                <pre className="max-h-[200px] overflow-auto p-3 font-mono text-[10.5px] leading-relaxed text-[#cdd3e1] whitespace-pre-wrap break-all">
                  {prettyBody(response.body)}
                </pre>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sequence section — only rendered for route nodes
// ---------------------------------------------------------------------------

type CopyState = 'idle' | 'copying' | 'copied' | 'error';

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      /* fall through to legacy path */
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.top = '0';
  ta.style.left = '0';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  if (!ok) throw new Error('copy failed');
}

// ---------------------------------------------------------------------------
// Flow section — rendered for function-backed nodes
// ---------------------------------------------------------------------------

const FLOW_NODE_TYPES = new Set<NodeType>(['controller', 'service', 'route', 'worker']);

function isFlowNode(type: NodeType): boolean {
  return FLOW_NODE_TYPES.has(type);
}

function FlowSection({ file, line }: { file: string; line: number }) {
  const [mermaidCode, setMermaidCode] = useState<string | null>(null);
  const [flowLoading, setFlowLoading] = useState(false);
  const [flowError, setFlowError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<CopyState>('idle');

  useEffect(() => {
    let cancelled = false;
    setMermaidCode(null);
    setFlowError(null);
    setFlowLoading(true);

    fetchFlow(file, line)
      .then((data) => {
        if (!cancelled) setMermaidCode(data.mermaid);
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setFlowError(err instanceof Error ? err.message : 'flow fetch failed');
      })
      .finally(() => {
        if (!cancelled) setFlowLoading(false);
      });

    return () => { cancelled = true; };
  }, [file, line]);

  async function handleCopyMermaid() {
    if (!mermaidCode) return;
    setCopyState('copying');
    try {
      await copyText(mermaidCode);
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 1500);
    } catch {
      setCopyState('error');
      setTimeout(() => setCopyState('idle'), 2000);
    }
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
          <GitBranch size={13} />
          Flow
        </div>
        {mermaidCode && (
          <button
            onClick={() => void handleCopyMermaid()}
            disabled={copyState === 'copying'}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors',
              copyState === 'copying'
                ? 'cursor-not-allowed text-faint'
                : copyState === 'copied'
                  ? 'text-[#2dd4bf]'
                  : copyState === 'error'
                    ? 'text-[#f87171]'
                    : 'text-muted hover:bg-white/5 hover:text-fg',
            )}
            title="Copy flowchart as Mermaid"
          >
            <Copy size={11} strokeWidth={2} />
            {copyState === 'copied'
              ? 'Copied!'
              : copyState === 'error'
                ? 'Failed'
                : copyState === 'copying'
                  ? 'Copying…'
                  : 'Copy Mermaid'}
          </button>
        )}
      </div>

      {flowLoading && (
        <div className="overflow-hidden rounded-xl border border-line bg-[#06070a] p-4 font-mono text-xs text-faint">
          Loading flowchart…
        </div>
      )}

      {!flowLoading && flowError && (
        <div className="overflow-hidden rounded-xl border border-line bg-[#06070a] p-4 font-mono text-xs text-[#f87171]">
          {flowError}
        </div>
      )}

      {!flowLoading && !flowError && mermaidCode && (
        <MermaidDiagram code={mermaidCode} />
      )}

      {!flowLoading && !flowError && !mermaidCode && (
        <div className="overflow-hidden rounded-xl border border-line bg-[#06070a] p-4 font-mono text-xs text-faint">
          No flowchart available.
        </div>
      )}
    </div>
  );
}

function SequenceSection({ nodeId, nodeName }: { nodeId: string; nodeName: string }) {
  const [seq, setSeq] = useState<RouteSequence | null>(null);
  const [seqLoading, setSeqLoading] = useState(false);
  const [copyState, setCopyState] = useState<CopyState>('idle');
  // Track which id we last successfully fetched — avoids double-fetch on re-render
  const fetchedRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSeq(null);
    setSeqLoading(true);
    fetchedRef.current = null;

    async function load() {
      // Try by id first; fall back to name if the server returns an error
      let result: RouteSequence | null = null;
      try {
        result = await fetchTrace(nodeId);
      } catch {
        try {
          result = await fetchTrace(nodeName);
        } catch {
          result = null;
        }
      }
      if (!cancelled) {
        setSeq(result);
        setSeqLoading(false);
        fetchedRef.current = nodeId;
      }
    }

    void load();
    return () => { cancelled = true; };
  }, [nodeId, nodeName]);

  async function handleCopyMermaid() {
    setCopyState('copying');
    try {
      // Try by id, fall back to name
      let text: string;
      try {
        text = await fetchSequenceMermaid(nodeId);
      } catch {
        text = await fetchSequenceMermaid(nodeName);
      }
      await copyText(text);
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 1500);
    } catch {
      setCopyState('error');
      setTimeout(() => setCopyState('idle'), 2000);
    }
  }

  return (
    <div>
      {/* Section header row */}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
          <ArrowRight size={13} />
          Sequence
        </div>
        <button
          onClick={handleCopyMermaid}
          disabled={copyState === 'copying'}
          className={cn(
            'flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors',
            copyState === 'copying'
              ? 'cursor-not-allowed text-faint'
              : copyState === 'copied'
                ? 'text-[#2dd4bf]'
                : copyState === 'error'
                  ? 'text-[#f87171]'
                  : 'text-muted hover:bg-white/5 hover:text-fg',
          )}
          title="Copy sequence as Mermaid"
        >
          <Copy size={11} strokeWidth={2} />
          {copyState === 'copied'
            ? 'Copied!'
            : copyState === 'error'
              ? 'Failed'
              : copyState === 'copying'
                ? 'Copying…'
                : 'Copy Mermaid'}
        </button>
      </div>

      {/* Content card */}
      <div className="overflow-hidden rounded-xl border border-line bg-[#06070a]">
        {seqLoading && (
          <div className="p-4 font-mono text-xs text-faint">Loading call chain…</div>
        )}

        {!seqLoading && seq && seq.messages.length === 0 && (
          <div className="p-4 font-mono text-xs text-faint">
            No downstream calls traced.
          </div>
        )}

        {!seqLoading && seq && seq.messages.length > 0 && (
          <div className="p-3 space-y-1">
            {/* Entry point label */}
            <div className="mb-2 flex items-center gap-2 pb-2 border-b border-line/60">
              <ParticipantDot node={seq.route} />
              <span className="font-mono text-[11px] text-fg truncate">{seq.route.name}</span>
              <span className="ml-auto font-mono text-[9px] uppercase tracking-widest text-[#2dd4bf]/70">entry</span>
            </div>

            {/* Message flow */}
            {seq.messages.map((msg, i) => {
              const fromNode = seq.participants.find((p) => p.id === msg.from);
              const toNode = seq.participants.find((p) => p.id === msg.to);
              const edgeColor = EDGE_KIND[msg.relation]?.color ?? '#565d70';

              return (
                <div
                  key={i}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.03]"
                >
                  {/* From participant */}
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    {fromNode && <ParticipantDot node={fromNode} />}
                    <span className="truncate font-mono text-[10.5px] text-muted">
                      {fromNode?.name ?? msg.from}
                    </span>
                  </div>

                  {/* Arrow + relation label */}
                  <div className="flex shrink-0 flex-col items-center gap-0.5">
                    <span
                      className="font-mono text-[8.5px] uppercase tracking-widest"
                      style={{ color: edgeColor }}
                    >
                      {msg.relation}
                    </span>
                    <span style={{ color: edgeColor }} className="text-xs leading-none">→</span>
                  </div>

                  {/* To participant */}
                  <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
                    <span className="truncate text-right font-mono text-[10.5px] text-muted">
                      {toNode?.name ?? msg.to}
                    </span>
                    {toNode && <ParticipantDot node={toNode} />}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!seqLoading && !seq && (
          <div className="p-4 font-mono text-xs text-faint">
            Could not load call chain.
          </div>
        )}
      </div>
    </div>
  );
}

/** A small colored dot representing a node's type */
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

// ---------------------------------------------------------------------------
// Shared layout helper
// ---------------------------------------------------------------------------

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
