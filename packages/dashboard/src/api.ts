import type { Graph, InsightsResponse, SourceSnippet, RouteSequence } from './types';

export async function fetchGraph(): Promise<Graph> {
  const res = await fetch('/api/graph');
  if (!res.ok) throw new Error((await res.json()).error ?? 'failed to load graph');
  return res.json();
}

export async function fetchInsights(): Promise<InsightsResponse> {
  const res = await fetch('/api/insights');
  if (res.status === 404) return { graphHash: '', layers: {} };
  if (!res.ok) throw new Error((await res.json()).error ?? 'failed to load insights');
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

export async function fetchFlow(file: string, line: number): Promise<{ name: string; mermaid: string }> {
  const res = await fetch(`/api/flow?file=${encodeURIComponent(file)}&line=${line}`);
  const body = await res.json() as { name?: string; mermaid?: string; error?: string };
  if (!res.ok || body.error) throw new Error(body.error ?? 'flow fetch failed');
  if (!body.name || !body.mermaid) throw new Error('invalid flow response');
  return { name: body.name, mermaid: body.mermaid };
}

export interface ProxyResponse {
  status?: number;
  statusText?: string;
  headers?: Record<string, string>;
  body?: string;
  timeMs?: number;
  error?: string;
}

export async function sendRequest(payload: {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string;
}): Promise<ProxyResponse> {
  const res = await fetch('/api/request', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json() as Promise<ProxyResponse>;
}
