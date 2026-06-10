import { type Project } from 'ts-morph';
import { relative, basename, dirname } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode } from '../types.js';
import { nodeId } from '../ids.js';

const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

export class NextApiAdapter implements Adapter {
  name = 'next';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];

    for (const sf of project.getSourceFiles()) {
      // Normalize path separators to forward slashes (Windows compat)
      const rel = relative(this.root, sf.getFilePath()).replace(/\\/g, '/');

      if (this.isAppRouterFile(rel)) {
        nodes.push(...this.discoverAppRoute(sf, rel));
      } else if (this.isPagesApiFile(rel)) {
        nodes.push(this.discoverPagesRoute(sf, rel));
      }
    }

    return { nodes, edges: [] };
  }

  // App Router: path contains /app/ and basename is route.ts or route.tsx
  private isAppRouterFile(rel: string): boolean {
    const base = basename(rel);
    return (rel.includes('/app/') || rel.startsWith('app/')) &&
      (base === 'route.ts' || base === 'route.tsx');
  }

  // Pages Router: path under pages/api/**/*.ts(x)
  private isPagesApiFile(rel: string): boolean {
    return (rel.startsWith('pages/api/') || rel.includes('/pages/api/')) &&
      (rel.endsWith('.ts') || rel.endsWith('.tsx'));
  }

  private discoverAppRoute(sf: import('ts-morph').SourceFile, rel: string): GraphNode[] {
    const routePath = this.appRouterPath(rel);
    const nodes: GraphNode[] = [];

    // Collect exported method names from the file
    const exportedNames = new Set<string>();

    // Check exported function declarations
    for (const fn of sf.getFunctions()) {
      if (fn.isExported()) {
        const name = fn.getName();
        if (name) exportedNames.add(name);
      }
    }

    // Check exported variable declarations (e.g. export const GET = ...)
    for (const [name] of sf.getExportedDeclarations()) {
      exportedNames.add(name);
    }

    for (const methodName of HTTP_METHODS) {
      if (!exportedNames.has(methodName)) continue;

      // Try to get line number from the actual declaration
      let line = 1;
      const decls = sf.getExportedDeclarations().get(methodName);
      if (decls && decls.length > 0) {
        line = decls[0].getStartLineNumber();
      }

      const name = `${methodName} ${routePath}`;
      nodes.push({
        id: nodeId('route', name),
        type: 'route',
        name,
        file: rel,
        line,
        meta: { method: methodName, path: routePath, framework: 'next' },
      });
    }

    return nodes;
  }

  private discoverPagesRoute(sf: import('ts-morph').SourceFile, rel: string): GraphNode {
    const routePath = this.pagesApiPath(rel);
    const name = `ALL ${routePath}`;
    return {
      id: nodeId('route', name),
      type: 'route',
      name,
      file: rel,
      line: 1,
      meta: { method: 'ALL', path: routePath, framework: 'next' },
    };
  }

  // Compute the URL path for an App Router route.ts file
  // e.g. app/api/users/[id]/route.ts -> /api/users/:id
  private appRouterPath(rel: string): string {
    // Find the index of /app/ (or starts with app/)
    let afterApp: string;
    const appIdx = rel.indexOf('/app/');
    if (appIdx !== -1) {
      afterApp = rel.slice(appIdx + '/app/'.length);
    } else if (rel.startsWith('app/')) {
      afterApp = rel.slice('app/'.length);
    } else {
      afterApp = rel;
    }

    // Remove the trailing /route.ts(x)
    const dir = dirname(afterApp); // e.g. api/users/[id]
    const segments = dir === '.' ? [] : dir.split('/');

    const converted = segments
      // Drop route-group segments wrapped in parentheses, e.g. (group)
      .filter((seg) => !/^\(.*\)$/.test(seg))
      // Convert dynamic segments
      .map((seg) => this.convertDynamicSegment(seg));

    return '/' + converted.join('/');
  }

  // Compute the URL path for a Pages API file
  // e.g. pages/api/health.ts -> /api/health
  // e.g. pages/api/users/index.ts -> /api/users
  private pagesApiPath(rel: string): string {
    let afterPagesApi: string;
    const pagesApiIdx = rel.indexOf('/pages/api/');
    if (pagesApiIdx !== -1) {
      afterPagesApi = rel.slice(pagesApiIdx + '/pages/api/'.length);
    } else if (rel.startsWith('pages/api/')) {
      afterPagesApi = rel.slice('pages/api/'.length);
    } else {
      afterPagesApi = rel;
    }

    // Strip extension
    const withoutExt = afterPagesApi.replace(/\.(tsx?)$/, '');
    // index -> ''
    const segments = withoutExt.split('/').map((seg) => {
      if (seg === 'index') return '';
      return this.convertDynamicSegment(seg);
    }).filter((seg, i, arr) => {
      // Remove trailing empty string from index
      return !(seg === '' && i === arr.length - 1 && arr.length > 1);
    });

    return '/api/' + segments.join('/');
  }

  // [id] -> :id, [...slug] -> :slug*, plain -> plain
  private convertDynamicSegment(seg: string): string {
    const catchAll = seg.match(/^\[\.\.\.(.+)\]$/);
    if (catchAll) return `:${catchAll[1]}*`;
    const dynamic = seg.match(/^\[(.+)\]$/);
    if (dynamic) return `:${dynamic[1]}`;
    return seg;
  }
}
