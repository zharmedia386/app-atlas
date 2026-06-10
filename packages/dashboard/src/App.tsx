import { useEffect, useState } from 'react';
import type { Graph } from './types';
import { fetchGraph } from './api';
import { Overview } from './components/Overview';
import { ArchitectureGraph } from './components/ArchitectureGraph';

export function App() {
  const [graph, setGraph] = useState<Graph | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchGraph().then(setGraph).catch((e) => setError(e.message));
  }, []);

  if (error) return <div style={{ padding: 24 }}>Error: {error}</div>;
  if (!graph) return <div style={{ padding: 24 }}>Loading…</div>;

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ padding: '12px 16px 0', margin: 0 }}>AppAtlas</h1>
      <Overview graph={graph} />
      <ArchitectureGraph graph={graph} />
    </div>
  );
}
