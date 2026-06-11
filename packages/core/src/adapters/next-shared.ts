import { type Project, type Node } from 'ts-morph';
import { relative, basename, dirname } from 'node:path';
import { nodeId } from '../ids.js';

const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

export interface NextRouteEntry {
  method: string;   // e.g. 'GET', 'POST', 'ALL'
  path: string;     // e.g. '/api/projects'
  routeId: string;  // nodeId('route', `${method} ${path}`)
  fn: Node;         // the handler node (for descendant-walk)
  file: string;     // relative path from root
  line: number;
}

/**
 * Enumerates all Next.js route handler entries (App Router + Pages Router)
 * across every source file in the ts-morph project, returning metadata
 * including the handler AST node for downstream DB-call scanning.
 */
export function collectNextRoutes(project: Project, root: string): NextRouteEntry[] {
  const results: NextRouteEntry[] = [];

  for (const sf of project.getSourceFiles()) {
    const rel = relative(root, sf.getFilePath()).replace(/\\/g, '/');

    if (isAppRouterFile(rel)) {
      results.push(...collectAppRouteEntries(sf, rel));
    } else if (isPagesApiFile(rel)) {
      const entry = collectPagesRouteEntry(sf, rel);
      if (entry) results.push(entry);
    }
  }

  return results;
}

function isAppRouterFile(rel: string): boolean {
  const base = basename(rel);
  return (rel.includes('/app/') || rel.startsWith('app/')) &&
    (base === 'route.ts' || base === 'route.tsx');
}

function isPagesApiFile(rel: string): boolean {
  return (rel.startsWith('pages/api/') || rel.includes('/pages/api/')) &&
    (rel.endsWith('.ts') || rel.endsWith('.tsx'));
}

function collectAppRouteEntries(sf: import('ts-morph').SourceFile, rel: string): NextRouteEntry[] {
  const routePath = appRouterPath(rel);
  const entries: NextRouteEntry[] = [];

  const exportedNames = new Set<string>();
  for (const fn of sf.getFunctions()) {
    if (fn.isExported()) {
      const name = fn.getName();
      if (name) exportedNames.add(name);
    }
  }
  for (const [name] of sf.getExportedDeclarations()) {
    exportedNames.add(name);
  }

  for (const methodName of HTTP_METHODS) {
    if (!exportedNames.has(methodName)) continue;

    let line = 1;
    let fn: Node = sf; // fallback: whole file
    const decls = sf.getExportedDeclarations().get(methodName);
    if (decls && decls.length > 0) {
      fn = decls[0];
      line = fn.getStartLineNumber();
    }

    const path = routePath;
    const name = `${methodName} ${path}`;
    entries.push({
      method: methodName,
      path,
      routeId: nodeId('route', name),
      fn,
      file: rel,
      line,
    });
  }

  return entries;
}

function collectPagesRouteEntry(sf: import('ts-morph').SourceFile, rel: string): NextRouteEntry | null {
  const path = pagesApiPath(rel);
  const name = `ALL ${path}`;
  return {
    method: 'ALL',
    path,
    routeId: nodeId('route', name),
    fn: sf,    // whole file; the default export is the handler
    file: rel,
    line: 1,
  };
}

function appRouterPath(rel: string): string {
  let afterApp: string;
  const appIdx = rel.indexOf('/app/');
  if (appIdx !== -1) {
    afterApp = rel.slice(appIdx + '/app/'.length);
  } else if (rel.startsWith('app/')) {
    afterApp = rel.slice('app/'.length);
  } else {
    afterApp = rel;
  }
  const dir = dirname(afterApp);
  const segments = dir === '.' ? [] : dir.split('/');
  const converted = segments
    .filter((seg) => !/^\(.*\)$/.test(seg))
    .map(convertDynamicSegment);
  return '/' + converted.join('/');
}

function pagesApiPath(rel: string): string {
  let afterPagesApi: string;
  const idx = rel.indexOf('/pages/api/');
  if (idx !== -1) {
    afterPagesApi = rel.slice(idx + '/pages/api/'.length);
  } else if (rel.startsWith('pages/api/')) {
    afterPagesApi = rel.slice('pages/api/'.length);
  } else {
    afterPagesApi = rel;
  }
  const withoutExt = afterPagesApi.replace(/\.(tsx?)$/, '');
  const segments = withoutExt.split('/').map((seg) => {
    if (seg === 'index') return '';
    return convertDynamicSegment(seg);
  }).filter((seg, i, arr) => !(seg === '' && i === arr.length - 1 && arr.length > 1));
  return '/api/' + segments.join('/');
}

function convertDynamicSegment(seg: string): string {
  const catchAll = seg.match(/^\[\.\.\.(.+)\]$/);
  if (catchAll) return `:${catchAll[1]}*`;
  const dynamic = seg.match(/^\[(.+)\]$/);
  if (dynamic) return `:${dynamic[1]}`;
  return seg;
}
