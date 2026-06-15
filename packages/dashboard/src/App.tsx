import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Telescope, GitBranch, Clock, AlertTriangle, Command, Sun, Moon } from 'lucide-react';
import type { Graph, GraphNode, NodeType } from './types';
import { fetchGraph } from './api';
import { StatBar } from './components/StatBar';
import { GraphCanvas } from './components/GraphCanvas';
import { DetailPanel } from './components/DetailPanel';
import { Sidebar } from './components/Sidebar';
import { ExplorerList } from './components/ExplorerList';
import { CommandPalette } from './components/CommandPalette';
import { ExportMenu } from './components/ExportMenu';
import { HealthView } from './components/HealthView';
import { FilesView } from './components/FilesView';
import { ComplianceView } from './components/ComplianceView';
import { SystemView } from './components/SystemView';
import { FeaturesView } from './components/FeaturesView';
import { ApiScreensView } from './components/ApiScreensView';
import { FlowsView } from './components/FlowsView';
import { FunctionFlowView } from './components/FunctionFlowView';

type View = 'graph' | 'health' | 'files' | 'compliance' | 'system' | 'features' | 'api' | 'flows' | 'flow' | NodeType;

const THEME_KEY = 'appatlas.theme';

function getInitialTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // localStorage unavailable
  }
  return 'dark';
}

function applyTheme(theme: 'dark' | 'light') {
  const root = document.documentElement;
  if (theme === 'light') {
    root.classList.add('light');
  } else {
    root.classList.remove('light');
  }
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function App() {
  const [graph, setGraph] = useState<Graph | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [view, setView] = useState<View>('graph');
  const [focusId, setFocusId] = useState<string | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(getInitialTheme);
  const flowRef = useRef<HTMLDivElement>(null);

  // Apply theme on mount and change
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    fetchGraph().then(setGraph).catch((e: Error) => setError(e.message));
    // live reload: server pushes on graph.json change (`appatlas watch`)
    const events = new EventSource('/api/events');
    events.onmessage = () => {
      fetchGraph().then(setGraph).catch(() => {});
    };
    return () => events.close();
  }, []);

  function handleViewChange(v: View) {
    setView(v);
    // Keep selected node when switching to graph, clear when switching to a list/health view
    if (v !== 'graph') setSelected(null);
  }

  function handleSelect(node: GraphNode) {
    setSelected(node);
    setView('graph');
  }

  function handleFocus(id: string) {
    setFocusId(id);
    setView('graph');
    setSelected(null);
  }

  function handleClearFocus() {
    setFocusId(null);
  }

  function toggleTheme() {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <div className="atlas-bg" />
      <div className="atlas-grid" />
      <div className="atlas-grain" />

      <div className="relative z-10 flex h-full flex-col">
        <Header
          graph={graph}
          view={view}
          containerRef={flowRef}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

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

            {/* Main content row: sidebar + canvas/list */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25, duration: 0.6 }}
              className="mx-5 mb-5 flex flex-1 gap-3 overflow-hidden"
            >
              {/* Sidebar */}
              <Sidebar graph={graph} view={view} onViewChange={handleViewChange} />

              {/* Main area */}
              <div className="glass relative flex-1 overflow-hidden rounded-3xl">
                {view === 'graph' ? (
                  <GraphCanvas
                    graph={graph}
                    selected={selected}
                    onSelect={setSelected}
                    containerRef={flowRef}
                    focusId={focusId}
                    onFocus={handleFocus}
                    onClearFocus={handleClearFocus}
                  />
                ) : view === 'health' ? (
                  <HealthView graph={graph} />
                ) : view === 'files' ? (
                  <FilesView graph={graph} />
                ) : view === 'compliance' ? (
                  <ComplianceView graph={graph} />
                ) : view === 'system' ? (
                  <SystemView graph={graph} />
                ) : view === 'features' ? (
                  <FeaturesView graph={graph} />
                ) : view === 'api' ? (
                  <ApiScreensView graph={graph} onSelect={handleSelect} />
                ) : view === 'flows' ? (
                  <FlowsView graph={graph} />
                ) : view === 'flow' ? (
                  <FunctionFlowView graph={graph} />
                ) : (
                  <ExplorerList
                    graph={graph}
                    type={view}
                    onSelect={(node) => {
                      handleSelect(node);
                    }}
                  />
                )}

                {/* DetailPanel overlays the main area */}
                <DetailPanel
                  node={selected}
                  onClose={() => setSelected(null)}
                  onFocus={handleFocus}
                />
              </div>
            </motion.div>
          </>
        )}
      </div>

      {/* Command palette — mounted at root so it's always available */}
      <CommandPalette graph={graph} onSelect={handleSelect} />
    </div>
  );
}

function Header({
  graph,
  view,
  containerRef,
  theme,
  onToggleTheme,
}: {
  graph: Graph | null;
  view: View;
  containerRef: React.RefObject<HTMLDivElement | null>;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}) {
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

      <div className="flex items-center gap-3">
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

        {/* Theme toggle */}
        <button
          onClick={onToggleTheme}
          className="glass grid h-9 w-9 place-items-center rounded-xl text-muted transition-colors hover:text-fg"
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun size={15} strokeWidth={2} /> : <Moon size={15} strokeWidth={2} />}
        </button>

        {/* ⌘K hint button */}
        <button
          onClick={() => {
            window.dispatchEvent(
              new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }),
            );
          }}
          className="glass flex items-center gap-2 rounded-xl px-3 py-2 font-mono text-[11px] text-muted transition-colors hover:text-fg"
          title="Open command palette (⌘K)"
        >
          <Command size={13} strokeWidth={2} />
          <span className="hidden sm:inline">⌘K</span>
        </button>

        {/* Export menu */}
        <ExportMenu containerRef={containerRef} view={view} />
      </div>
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
