import type { Graph } from '../types';

export function Overview({ graph }: { graph: Graph }) {
  const cards: { label: string; value: number }[] = [
    { label: 'Routes', value: graph.stats.route },
    { label: 'Controllers', value: graph.stats.controller },
    { label: 'Services', value: graph.stats.service },
    { label: 'Tables', value: graph.stats.table },
  ];
  return (
    <div style={{ display: 'flex', gap: 16, padding: 16 }}>
      {cards.map((c) => (
        <div key={c.label} style={{ border: '1px solid #ddd', borderRadius: 8, padding: 16, minWidth: 120 }}>
          <div style={{ fontSize: 32, fontWeight: 700 }}>{c.value}</div>
          <div style={{ color: '#666' }}>{c.label}</div>
        </div>
      ))}
    </div>
  );
}
