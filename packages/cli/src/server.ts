import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync, existsSync, statSync, realpathSync, watchFile } from 'node:fs';
import { join, resolve, extname, relative, isAbsolute, dirname } from 'node:path';
import { toMermaid, toAgentContext, routeSequence, toMermaidSequence, functionFlowchart, graphHash } from '@appatlas/core';
import type { Graph } from '@appatlas/core';
import { readAllInsights } from './insights-store.js';

// ---------------------------------------------------------------------------
// Local-target guard — used by the proxy endpoint
// ---------------------------------------------------------------------------

const PRIVATE_IPV4 = /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;

/** Returns true only when the URL targets a local / private address. */
export function isLocalTarget(urlString: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  // URL.hostname strips the brackets from IPv6 literals, so [::1] → ::1
  const h = parsed.hostname;
  if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1' || h === '[::1]') return true;
  if (h.endsWith('.local') || h.endsWith('.test')) return true;
  if (PRIVATE_IPV4.test(h)) return true;
  return false;
}

export interface ServerConfig {
  root: string;
  graphFile: string;
  dashboardDir: string;
  route: string;
  host: string;
  port: number;
}

const MIME: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.map': 'application/json',
};

export function resolveSafeSource(root: string, rel: string): string {
  if (isAbsolute(rel)) {
    const r = relative(root, rel);
    if (r.startsWith('..')) throw new Error('path outside root');
    return resolve(root, r);
  }
  const abs = resolve(root, rel);
  if (relative(root, abs).startsWith('..')) throw new Error('path outside root');
  return abs;
}

/**
 * True if the symlink-resolved `absReal` path stays inside `root`. Canonicalizes
 * the root too, so a project under a symlinked path (macOS /tmp -> /private/tmp)
 * isn't falsely rejected.
 */
export function isWithinRoot(root: string, absReal: string): boolean {
  const realRoot = realpathSync(root);
  return !relative(realRoot, absReal).startsWith('..');
}

export function createDashboardServer(config: ServerConfig) {
  // live-reload: SSE clients are notified whenever graph.json changes on disk
  // (e.g. `appatlas watch` re-scans, or a manual re-scan in another terminal).
  const sseClients = new Set<ServerResponse>();
  watchFile(config.graphFile, { interval: 400 }, (cur, prev) => {
    if (cur.mtimeMs !== prev.mtimeMs) {
      for (const client of sseClients) client.write('data: reload\n\n');
    }
  });

  return createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', `http://${config.host}:${config.port}`);
    const path = url.pathname;
    if (req.method === 'POST' && path === '/api/request') return sendRequest(req, res);
    if (path === '/api/graph') return sendGraph(res, config);
    if (path === '/api/source') return sendSource(res, config, url);
    if (path === '/api/export') return sendExport(res, config, url);
    if (path === '/api/trace') return sendTrace(res, config, url);
    if (path === '/api/flow') return sendFlow(res, config, url);
    if (path === '/api/events') return sendEvents(res, sseClients);
    if (path === '/api/insights') return sendInsights(res, config);
    return sendStatic(res, config, path);
  });
}

// ---------------------------------------------------------------------------
// API proxy — forwards requests to local addresses only
// ---------------------------------------------------------------------------

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
const BODY_LIMIT = 100 * 1024; // 100 KB response body cap

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function json(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) });
  res.end(text);
}

async function sendRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    let payload: { method?: unknown; url?: unknown; headers?: unknown; body?: unknown };
    try {
      payload = JSON.parse(await readBody(req)) as typeof payload;
    } catch {
      json(res, 400, { error: 'invalid JSON body' });
      return;
    }

    const method = (typeof payload.method === 'string' ? payload.method.toUpperCase() : '');
    if (!ALLOWED_METHODS.has(method)) {
      json(res, 400, { error: `method not allowed: ${payload.method ?? '(missing)'}` });
      return;
    }

    const targetUrl = typeof payload.url === 'string' ? payload.url : '';
    if (!isLocalTarget(targetUrl)) {
      json(res, 403, { error: 'target not allowed (local addresses only)' });
      return;
    }

    const reqHeaders: Record<string, string> = {};
    if (payload.headers && typeof payload.headers === 'object' && !Array.isArray(payload.headers)) {
      for (const [k, v] of Object.entries(payload.headers as Record<string, unknown>)) {
        if (typeof v === 'string') reqHeaders[k] = v;
      }
    }

    const hasBody = method !== 'GET' && method !== 'HEAD';
    const fetchBody = hasBody && payload.body != null
      ? (typeof payload.body === 'string' ? payload.body : JSON.stringify(payload.body))
      : undefined;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    const t0 = Date.now();

    try {
      const upstream = await fetch(targetUrl, {
        method,
        headers: reqHeaders,
        body: fetchBody,
        signal: controller.signal,
      });
      clearTimeout(timer);
      const timeMs = Date.now() - t0;

      const responseHeaders: Record<string, string> = {};
      upstream.headers.forEach((value, key) => { responseHeaders[key] = value; });

      const rawBody = await upstream.text();
      const body = rawBody.length > BODY_LIMIT ? rawBody.slice(0, BODY_LIMIT) + '\n[truncated]' : rawBody;

      json(res, 200, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders,
        body,
        timeMs,
      });
    } catch (err: unknown) {
      clearTimeout(timer);
      const timeMs = Date.now() - t0;
      const message = err instanceof Error ? err.message : String(err);
      json(res, 200, { error: message, timeMs });
    }
  } catch (err: unknown) {
    // Last-resort — never crash the server
    const message = err instanceof Error ? err.message : 'internal error';
    json(res, 500, { error: message });
  }
}

function sendEvents(res: ServerResponse, clients: Set<ServerResponse>): void {
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  res.write('retry: 2000\n\n');
  clients.add(res);
  res.on('close', () => clients.delete(res));
}

function sendGraph(res: ServerResponse, config: ServerConfig): void {
  if (!existsSync(config.graphFile)) {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'No graph found. Run `appatlas scan` first.' }));
    return;
  }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(readFileSync(config.graphFile, 'utf8'));
}

function sendExport(res: ServerResponse, config: ServerConfig, url: URL): void {
  if (!existsSync(config.graphFile)) {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'No graph found. Run `appatlas scan` first.' }));
    return;
  }
  const raw = readFileSync(config.graphFile, 'utf8');
  const format = url.searchParams.get('format') ?? 'mermaid';
  if (format === 'mermaid') {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(toMermaid(JSON.parse(raw)));
    return;
  }
  if (format === 'json') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(raw);
    return;
  }
  if (format === 'context') {
    res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8' });
    res.end(toAgentContext(JSON.parse(raw)));
    return;
  }
  if (format === 'sequence') {
    const route = url.searchParams.get('route');
    if (!route) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'missing required param: route' }));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(toMermaidSequence(JSON.parse(raw), route));
    return;
  }
  res.writeHead(400, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: `unknown format: ${format}` }));
}

function sendTrace(res: ServerResponse, config: ServerConfig, url: URL): void {
  if (!existsSync(config.graphFile)) {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'No graph found. Run `appatlas scan` first.' }));
    return;
  }
  const route = url.searchParams.get('route');
  if (!route) {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'missing required param: route' }));
    return;
  }
  const graph = JSON.parse(readFileSync(config.graphFile, 'utf8'));
  const seq = routeSequence(graph, route);
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(seq ?? { error: 'route not found' }));
}

function sendSource(res: ServerResponse, config: ServerConfig, url: URL): void {
  const file = url.searchParams.get('file') ?? '';
  const line = Number(url.searchParams.get('line') ?? '0');
  let abs: string;
  try {
    abs = resolveSafeSource(config.root, file);
  } catch {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'invalid source request' }));
    return;
  }
  if (!existsSync(abs)) {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'source file not found' }));
    return;
  }
  // re-verify the real (symlink-resolved) path stays inside root, else a symlink
  // planted in the project could leak files outside it
  const real = realpathSync(abs);
  if (!isWithinRoot(config.root, real)) {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'invalid source request' }));
    return;
  }
  const lines = readFileSync(real, 'utf8').split('\n');
  const from = Math.max(0, line - 6);
  const to = Math.min(lines.length, line + 5);
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ file, from: from + 1, snippet: lines.slice(from, to).join('\n') }));
}

function sendFlow(res: ServerResponse, config: ServerConfig, url: URL): void {
  const file = url.searchParams.get('file') ?? '';
  const lineParam = url.searchParams.get('line') ?? '';
  const line = Number(lineParam);

  let abs: string;
  try {
    abs = resolveSafeSource(config.root, file);
  } catch {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'invalid source request' }));
    return;
  }

  if (!existsSync(abs)) {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'source file not found' }));
    return;
  }

  const real = realpathSync(abs);
  if (!isWithinRoot(config.root, real)) {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'invalid source request' }));
    return;
  }

  const result = functionFlowchart(real, isNaN(line) ? 1 : line);
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(result ?? { error: 'no function found' }));
}

function sendInsights(res: ServerResponse, config: ServerConfig): void {
  if (!existsSync(config.graphFile)) {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'No graph found. Run `appatlas scan` first.' }));
    return;
  }

  const graph: Graph = JSON.parse(readFileSync(config.graphFile, 'utf8'));
  const currentHash = graphHash(graph);

  // insights live next to graph.json: <graphFile's parent>/insights/
  const outDirPath = dirname(config.graphFile);
  // root is config.root; outDir is relative outDir name (parent dir of graphFile relative to root)
  const outDir = relative(config.root, outDirPath) || '.';
  const stored = readAllInsights(config.root, outDir);

  const layers: Record<string, object> = {};
  for (const insight of stored) {
    layers[insight.layer] = {
      ...insight,
      stale: insight.graphHash !== currentHash,
    };
  }

  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ graphHash: currentHash, layers }));
}

function sendStatic(res: ServerResponse, config: ServerConfig, path: string): void {
  let rel = path;
  if (rel === '/' || rel === config.route || rel === `${config.route}/`) {
    rel = '/index.html';
  } else if (rel.startsWith(config.route)) {
    rel = rel.slice(config.route.length) || '/index.html';
  }
  const file = join(config.dashboardDir, rel.replace(/^\/+/, ''));
  const within = !relative(config.dashboardDir, file).startsWith('..');
  if (within && existsSync(file) && statSync(file).isFile()) {
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
    return;
  }
  // SPA fallback to index.html
  const index = join(config.dashboardDir, 'index.html');
  if (existsSync(index)) {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(readFileSync(index));
    return;
  }
  res.writeHead(404);
  res.end('Not found');
}
