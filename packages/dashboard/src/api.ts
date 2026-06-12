import type { Graph, SourceSnippet, RouteSequence } from './types';

export async function fetchGraph(): Promise<Graph> {
  const res = await fetch('/api/graph');
  if (!res.ok) throw new Error((await res.json()).error ?? 'failed to load graph');
  return res.json();
}

export async function fetchSource(file: string, line: number): Promise<SourceSnippet> {
  const res = await fetch(`/api/source?file=${encodeURIComponent(file)}&line=${line}`);
  if (!res.ok) throw new Error('failed to load source');
  return res.json();
}

export async function fetchExport(format: 'mermaid' | 'json' | 'context'): Promise<string> {
  const res = await fetch(`/api/export?format=${format}`);
  if (!res.ok) throw new Error('export failed');
  return res.text();
}

export async function fetchTrace(route: string): Promise<RouteSequence> {
  const res = await fetch(`/api/trace?route=${encodeURIComponent(route)}`);
  if (!res.ok) throw new Error((await res.json()).error ?? 'trace failed');
  return res.json();
}

export async function fetchSequenceMermaid(route: string): Promise<string> {
  const res = await fetch(`/api/export?format=sequence&route=${encodeURIComponent(route)}`);
  if (!res.ok) throw new Error('sequence export failed');
  return res.text();
}
