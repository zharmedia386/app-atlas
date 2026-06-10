import { useEffect, useState } from 'react';
import type { GraphNode, SourceSnippet } from '../types';
import { fetchSource } from '../api';

export function SourcePanel({ node, onClose }: { node: GraphNode | null; onClose: () => void }) {
  const [src, setSrc] = useState<SourceSnippet | null>(null);

  useEffect(() => {
    setSrc(null);
    if (node?.file && node.line) fetchSource(node.file, node.line).then(setSrc).catch(() => setSrc(null));
  }, [node]);

  if (!node) return null;
  return (
    <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 420, background: '#fff', borderLeft: '1px solid #ddd', padding: 16, overflow: 'auto' }}>
      <button onClick={onClose} style={{ float: 'right' }}>×</button>
      <h3>{node.name}</h3>
      <div style={{ color: '#666', fontSize: 12 }}>{node.type}</div>
      {node.file && <div style={{ fontSize: 12, margin: '8px 0' }}>{node.file}:{node.line}</div>}
      {node.meta && <pre style={{ fontSize: 11, background: '#f6f6f6', padding: 8 }}>{JSON.stringify(node.meta, null, 2)}</pre>}
      {src && (
        <pre style={{ fontSize: 12, background: '#1e1e1e', color: '#eee', padding: 12, borderRadius: 6, overflow: 'auto' }}>
          {src.snippet}
        </pre>
      )}
    </div>
  );
}
