# Route→DB Queries Edges for Function-Based Frameworks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Link Next.js App/Pages Router routes, Express routes, and Hono routes to the Prisma DB tables they query, emitting `queries` edges into the AppAtlas graph just as NestJS class-based adapters already do.

**Architecture:** Extract two shared helpers (prisma model reader + Next route enumerator), then implement `RouteQueriesAdapter` that walks handler function bodies for `<x>.<model>.<method>(...)` call patterns and emits `queries` edges from route node ids to table node ids. Register the new adapter in `scan.ts`. Edges whose endpoint node ids don't yet exist are silently dropped by `buildGraph`, so over-emitting is safe.

**Tech Stack:** TypeScript, ts-morph AST walking, Vitest, pnpm workspaces.

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `packages/core/src/adapters/prisma-schema.ts` | **Create** | `readPrismaModels(root)` — multi-file Prisma schema parser |
| `packages/core/src/adapters/prisma.ts` | **Modify** | Import `readPrismaModels` instead of inline `readModels()` |
| `packages/core/src/adapters/next-shared.ts` | **Create** | `collectNextRoutes(project, root)` returning `{ method, path, routeId, fn, file, line }[]` |
| `packages/core/src/adapters/next.ts` | **Modify** | Refactor `discoverAppRoute` / `discoverPagesRoute` to use `collectNextRoutes` |
| `packages/core/src/adapters/route-queries.ts` | **Create** | `RouteQueriesAdapter` — emits `queries` edges only (no nodes) |
| `packages/core/src/scan.ts` | **Modify** | Register `RouteQueriesAdapter` |
| `packages/core/test/fixtures/next-prisma/tsconfig.json` | **Create** | Fixture tsconfig |
| `packages/core/test/fixtures/next-prisma/prisma/schema.prisma` | **Create** | Fixture schema with `Project` + `User` models |
| `packages/core/test/fixtures/next-prisma/app/api/projects/route.ts` | **Create** | Fixture route that calls `prisma.project.findMany()` (GET) and `prisma.project.create()` (POST) |
| `packages/core/test/fixtures/next-prisma/lib/db.ts` | **Create** | Minimal stub (for parse; actual import resolution not needed) |
| `packages/core/test/fixtures/express-basic/prisma/schema.prisma` | **Create** | Add `model User` to the express fixture |
| `packages/core/test/fixtures/express-basic/src/routes.ts` | **Modify** | Add `prisma.user.findMany()` inside one route handler |
| `packages/core/test/route-queries.test.ts` | **Create** | Tests for `RouteQueriesAdapter` |

---

## Key ID Facts (verified from source)

- `nodeId(type, name)` → kebab-cases the name then prefixes with `type:`.  
  - `nodeId('route', 'GET /api/projects')` → `'route:get-api-projects'`  
  - `nodeId('route', 'POST /api/projects')` → `'route:post-api-projects'`  
  - `nodeId('table', 'Project')` → `'table:project'`  
  - `nodeId('table', 'User')` → `'table:user'`  
- `edgeId('queries', source, target)` → `'queries:${source}->${target}'`
- `NextApiAdapter` App Router path: strips `/app/` prefix + `route.ts` suffix, converts `[id]` → `:id`.  
  - `app/api/projects/route.ts` → path `/api/projects` → route names `GET /api/projects` / `POST /api/projects`.
- Express verb: `methodName === 'all' ? 'ALL' : methodName.toUpperCase()`.
- The `express-basic` fixture currently has 3 routes: `GET /users`, `POST /users`, `DELETE /users/:id`. Tests assert exactly 3 — **do NOT add a new route call**; instead call `prisma.user.findMany()` **inside** an existing handler body (e.g., the `GET /users` arrow function).

---

## Task 1: Extract `readPrismaModels` helper

**Files:**
- Create: `packages/core/src/adapters/prisma-schema.ts`
- Modify: `packages/core/src/adapters/prisma.ts` (lines 1-76)

- [ ] **Step 1.1: Write failing test (import-level — just verify the export exists)**

Open `packages/core/test/prisma.test.ts` and verify it currently passes (we're not changing its assertions). The real guard is: after modification, the three existing prisma tests must still pass unchanged.

- [ ] **Step 1.2: Create `prisma-schema.ts`**

```ts
// packages/core/src/adapters/prisma-schema.ts
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Reads all Prisma model names from the `prisma/` directory (supports both
 * single-file schema.prisma and multi-file folder schemas).
 *
 * Returns a Map from lowercased model name → original name.
 * e.g.  "user" → "User",  "project" → "Project"
 */
export function readPrismaModels(root: string): Map<string, string> {
  const out = new Map<string, string>();
  const prismaDir = join(root, 'prisma');
  if (!existsSync(prismaDir)) return out;
  for (const file of prismaFiles(prismaDir)) {
    const text = readFileSync(file, 'utf8');
    const re = /^\s*model\s+(\w+)\s*\{/gm;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) out.set(m[1].toLowerCase(), m[1]);
  }
  return out;
}

function prismaFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.prisma'))
    .map((entry) => join(entry.parentPath, entry.name));
}
```

- [ ] **Step 1.3: Modify `prisma.ts` to import from `prisma-schema.ts`**

Replace the entire file content with:

```ts
// packages/core/src/adapters/prisma.ts
import { type Project, SyntaxKind } from 'ts-morph';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';
import { readPrismaModels } from './prisma-schema.js';

export class PrismaAdapter implements Adapter {
  name = 'prisma';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];

    const models = readPrismaModels(this.root); // lowercased model name -> original name
    const tableIdByModelLower = new Map<string, string>();
    for (const [lower, original] of models) {
      const id = nodeId('table', original);
      nodes.push({ id, type: 'table', name: original, meta: { model: original } });
      tableIdByModelLower.set(lower, id);
    }

    for (const cls of project.getSourceFiles().flatMap((f) => f.getClasses())) {
      const name = cls.getName();
      if (!name) continue;
      // Prisma calls can live in services OR directly in controllers (no service
      // layer). The query source is whichever node represents this class.
      const consumerId = cls.getDecorator('Controller')
        ? nodeId('controller', name)
        : cls.getDecorator('Injectable')
          ? nodeId('service', name)
          : null;
      if (!consumerId) continue;

      for (const call of cls.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expr = call.getExpression();
        if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;
        // shape: <something>.<model>.<method>(...)
        const modelAccess = expr.getExpression();
        if (!modelAccess.isKind(SyntaxKind.PropertyAccessExpression)) continue;
        const modelName = modelAccess.getName().toLowerCase();
        const tableId = tableIdByModelLower.get(modelName);
        if (!tableId) continue;
        edges.push({
          id: edgeId('queries', consumerId, tableId),
          source: consumerId, target: tableId, relation: 'queries',
        });
      }
    }

    return { nodes, edges };
  }
}
```

- [ ] **Step 1.4: Run prisma tests to confirm still green**

```bash
pnpm --filter @appatlas/core test -- --reporter=verbose test/prisma.test.ts test/prisma-multifile.test.ts
```

Expected output:
```
✓ PrismaAdapter > creates table nodes from schema.prisma models
✓ PrismaAdapter > creates queries edges from prisma.<model>.<method>() calls
✓ PrismaAdapter > creates queries edges from prisma calls made directly in a controller
✓ PrismaAdapter — multi-file schema > discovers models from prisma/models/*.prisma
```

- [ ] **Step 1.5: Commit**

```bash
git add packages/core/src/adapters/prisma-schema.ts packages/core/src/adapters/prisma.ts
git commit -m "refactor(core): extract readPrismaModels into prisma-schema.ts"
```

---

## Task 2: Extract `collectNextRoutes` shared helper

**Files:**
- Create: `packages/core/src/adapters/next-shared.ts`
- Modify: `packages/core/src/adapters/next.ts`

The goal: move the route-enumeration logic out of `NextApiAdapter.discoverAppRoute` and `discoverPagesRoute` into a shared function that also returns the handler **function node** (`fn`) per route. `NextApiAdapter` then builds its nodes from these results. The emitted node ids and meta must be byte-identical to current output.

- [ ] **Step 2.1: Understand what `collectNextRoutes` must return**

Per the spec, each entry: `{ method: string; path: string; routeId: string; fn: import('ts-morph').Node; file: string; line: number }`.

- For App Router: `fn` = the first `Node` from `sf.getExportedDeclarations().get(methodName)`  
- For Pages Router: `fn` = the whole source file (handler is the default export)  
- `routeId` = `nodeId('route', name)` where `name = \`${verb} ${path}\``

- [ ] **Step 2.2: Create `next-shared.ts`**

```ts
// packages/core/src/adapters/next-shared.ts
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
```

- [ ] **Step 2.3: Refactor `next.ts` to use `collectNextRoutes`**

Replace the entire file content:

```ts
// packages/core/src/adapters/next.ts
import { type Project } from 'ts-morph';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode } from '../types.js';
import { collectNextRoutes } from './next-shared.js';

export class NextApiAdapter implements Adapter {
  name = 'next';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];

    for (const entry of collectNextRoutes(project, this.root)) {
      nodes.push({
        id: entry.routeId,
        type: 'route',
        name: `${entry.method} ${entry.path}`,
        file: entry.file,
        line: entry.line,
        meta: { method: entry.method, path: entry.path, framework: 'next' },
      });
    }

    return { nodes, edges: [] };
  }
}
```

- [ ] **Step 2.4: Run Next.js tests to confirm output is byte-identical**

```bash
pnpm --filter @appatlas/core test -- --reporter=verbose test/next.test.ts
```

Expected:
```
✓ NextApiAdapter – App Router > discovers GET /api/users
✓ NextApiAdapter – App Router > discovers POST /api/users
✓ NextApiAdapter – App Router > discovers GET /api/users/:id (dynamic segment)
✓ NextApiAdapter – Pages Router > discovers ALL /api/health
✓ NextApiAdapter – totals > emits exactly 4 route nodes
✓ NextApiAdapter – totals > emits no edges
```

- [ ] **Step 2.5: Commit**

```bash
git add packages/core/src/adapters/next-shared.ts packages/core/src/adapters/next.ts
git commit -m "refactor(core): extract collectNextRoutes into next-shared.ts"
```

---

## Task 3: Create fixture `next-prisma`

**Files:**
- Create: `packages/core/test/fixtures/next-prisma/tsconfig.json`
- Create: `packages/core/test/fixtures/next-prisma/prisma/schema.prisma`
- Create: `packages/core/test/fixtures/next-prisma/app/api/projects/route.ts`
- Create: `packages/core/test/fixtures/next-prisma/lib/db.ts`

- [ ] **Step 3.1: Create the tsconfig**

```json
// packages/core/test/fixtures/next-prisma/tsconfig.json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true
  },
  "include": ["app", "lib"]
}
```

- [ ] **Step 3.2: Create the Prisma schema**

```prisma
// packages/core/test/fixtures/next-prisma/prisma/schema.prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

model Project {
  id   Int    @id @default(autoincrement())
  name String
}

model User {
  id    Int    @id @default(autoincrement())
  email String @unique
}
```

- [ ] **Step 3.3: Create the route handler**

```ts
// packages/core/test/fixtures/next-prisma/app/api/projects/route.ts
import { prisma } from '../../../lib/db';

export async function GET() {
  return Response.json(await prisma.project.findMany());
}

export async function POST() {
  return Response.json(await prisma.project.create({ data: {} }));
}
```

- [ ] **Step 3.4: Create the db stub**

```ts
// packages/core/test/fixtures/next-prisma/lib/db.ts
// Stub — real Prisma client not needed; adapter does syntactic parsing only.
export const prisma = {} as any;
```

- [ ] **Step 3.5: Verify fixture parses without error**

```bash
node -e "
const { createProject } = await import('./packages/core/dist/scanner.js');
const p = createProject('packages/core/test/fixtures/next-prisma');
console.log('Source files:', p.getSourceFiles().length);
" 2>&1
```

(Alternatively, this will be validated implicitly by the tests in Task 4.)

- [ ] **Step 3.6: Commit**

```bash
git add packages/core/test/fixtures/next-prisma/
git commit -m "test(core): add next-prisma fixture (Project + User schema, GET/POST route handlers)"
```

---

## Task 4: Augment `express-basic` fixture with a Prisma call

**Files:**
- Create: `packages/core/test/fixtures/express-basic/prisma/schema.prisma`
- Modify: `packages/core/test/fixtures/express-basic/src/routes.ts`

The existing express test asserts exactly 3 routes and no edges. Adding a `prisma.user.findMany()` call **inside** the existing `GET /users` handler body does **not** add a new route node, so the count stays at 3.

- [ ] **Step 4.1: Create express-basic Prisma schema**

```prisma
// packages/core/test/fixtures/express-basic/prisma/schema.prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

model User {
  id    Int    @id @default(autoincrement())
  email String @unique
}
```

- [ ] **Step 4.2: Modify `routes.ts` to call `prisma.user.findMany()` inside GET /users**

Replace the file content with:

```ts
// packages/core/test/fixtures/express-basic/src/routes.ts
import express from 'express';
import { prisma } from './db';

const app = express();
app.get('/users', async (req, res) => {
  const users = await prisma.user.findMany();
  res.json(users);
});
app.post('/users', (req, res) => res.json({}));
const router = express.Router();
router.delete('/users/:id', (req, res) => res.sendStatus(204));
```

- [ ] **Step 4.3: Create `db.ts` stub for the fixture**

```ts
// packages/core/test/fixtures/express-basic/src/db.ts
// Stub — real Prisma client not needed; adapter does syntactic parsing only.
export const prisma = {} as any;
```

- [ ] **Step 4.4: Run existing express tests — must still be green**

```bash
pnpm --filter @appatlas/core test -- --reporter=verbose test/express.test.ts
```

Expected: all 6 existing express tests pass. (The express adapter emits no edges, so the `emits no edges` assertion is still true — `RouteQueriesAdapter` doesn't exist yet.)

- [ ] **Step 4.5: Commit**

```bash
git add packages/core/test/fixtures/express-basic/
git commit -m "test(core): add prisma.user.findMany() to express-basic GET /users handler and schema"
```

---

## Task 5: Write failing `route-queries.test.ts` (TDD — RED phase)

**Files:**
- Create: `packages/core/test/route-queries.test.ts`

- [ ] **Step 5.1: Create the test file**

```ts
// packages/core/test/route-queries.test.ts
import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { NextApiAdapter } from '../src/adapters/next.js';
import { PrismaAdapter } from '../src/adapters/prisma.js';
import { ExpressAdapter } from '../src/adapters/express.js';
import { RouteQueriesAdapter } from '../src/adapters/route-queries.js';
import { buildGraph } from '../src/graph-builder.js';

const here = dirname(fileURLToPath(import.meta.url));

// ─── Next.js + Prisma fixture ────────────────────────────────────────────────

describe('RouteQueriesAdapter – Next.js', () => {
  const nextRoot = join(here, 'fixtures/next-prisma');

  function runNextGraph() {
    const project = createProject(nextRoot);
    const nextResult = new NextApiAdapter(nextRoot).discover(project);
    const prismaResult = new PrismaAdapter(nextRoot).discover(project);
    const routeQueriesResult = new RouteQueriesAdapter(nextRoot).discover(project);
    const nodes = [...nextResult.nodes, ...prismaResult.nodes, ...routeQueriesResult.nodes];
    const edges = [...nextResult.edges, ...prismaResult.edges, ...routeQueriesResult.edges];
    return buildGraph({ root: nextRoot, nodes, edges });
  }

  it('emits a queries edge from GET /api/projects → table:project', () => {
    const graph = runNextGraph();
    // Log all route ids to make debugging easy if this fails
    const routeIds = graph.nodes.filter((n) => n.type === 'route').map((n) => n.id);
    console.log('Route IDs:', routeIds);

    const edge = graph.edges.find(
      (e) => e.relation === 'queries' &&
        e.source === 'route:get-api-projects' &&
        e.target === 'table:project',
    );
    expect(edge, `Expected queries edge from route:get-api-projects → table:project. Route IDs: ${routeIds}`).toBeDefined();
  });

  it('emits a queries edge from POST /api/projects → table:project', () => {
    const graph = runNextGraph();
    const edge = graph.edges.find(
      (e) => e.relation === 'queries' &&
        e.source === 'route:post-api-projects' &&
        e.target === 'table:project',
    );
    expect(edge).toBeDefined();
  });

  it('emits no node entries (adapter is edge-only)', () => {
    const project = createProject(nextRoot);
    const { nodes } = new RouteQueriesAdapter(nextRoot).discover(project);
    expect(nodes).toHaveLength(0);
  });

  it('deduplicates edges (calling discover twice does not produce duplicates)', () => {
    const graph = runNextGraph();
    const queriesEdges = graph.edges.filter((e) => e.relation === 'queries');
    const ids = queriesEdges.map((e) => e.id);
    expect(ids.length).toBe(new Set(ids).size);
  });
});

// ─── Express + Prisma fixture ────────────────────────────────────────────────

describe('RouteQueriesAdapter – Express', () => {
  const expressRoot = join(here, 'fixtures/express-basic');

  function runExpressGraph() {
    const project = createProject(expressRoot);
    const expressResult = new ExpressAdapter(expressRoot).discover(project);
    const prismaResult = new PrismaAdapter(expressRoot).discover(project);
    const routeQueriesResult = new RouteQueriesAdapter(expressRoot).discover(project);
    const nodes = [...expressResult.nodes, ...prismaResult.nodes, ...routeQueriesResult.nodes];
    const edges = [...expressResult.edges, ...prismaResult.edges, ...routeQueriesResult.edges];
    return buildGraph({ root: expressRoot, nodes, edges });
  }

  it('emits a queries edge from GET /users → table:user', () => {
    const graph = runExpressGraph();
    const routeIds = graph.nodes.filter((n) => n.type === 'route').map((n) => n.id);
    console.log('Express route IDs:', routeIds);

    const edge = graph.edges.find(
      (e) => e.relation === 'queries' &&
        e.source === 'route:get-users' &&
        e.target === 'table:user',
    );
    expect(edge, `Expected queries edge from route:get-users → table:user. Route IDs: ${routeIds}`).toBeDefined();
  });

  it('does not emit queries edges for routes with no prisma calls', () => {
    const graph = runExpressGraph();
    // POST /users and DELETE /users/:id have no prisma calls
    const postEdge = graph.edges.find(
      (e) => e.relation === 'queries' && e.source === 'route:post-users',
    );
    expect(postEdge).toBeUndefined();
  });
});
```

- [ ] **Step 5.2: Run the test to confirm it FAILS (import error expected)**

```bash
pnpm --filter @appatlas/core test -- test/route-queries.test.ts 2>&1 | head -20
```

Expected: Error like `Cannot find module '../src/adapters/route-queries.js'` — confirming we're in the RED phase.

- [ ] **Step 5.3: Commit the failing test**

```bash
git add packages/core/test/route-queries.test.ts
git commit -m "test(core): add failing route-queries tests (TDD red phase)"
```

---

## Task 6: Implement `RouteQueriesAdapter` (GREEN phase)

**Files:**
- Create: `packages/core/src/adapters/route-queries.ts`

- [ ] **Step 6.1: Implement the adapter**

```ts
// packages/core/src/adapters/route-queries.ts
import { type Project, SyntaxKind, type Node } from 'ts-morph';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';
import { readPrismaModels } from './prisma-schema.js';
import { collectNextRoutes } from './next-shared.js';

const EXPRESS_HONO_HTTP_METHODS = new Set([
  'get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'all',
]);

/**
 * Emits `queries` edges from function-based route handlers (Next.js App Router,
 * Next.js Pages Router, Express, Hono) to Prisma DB table nodes.
 *
 * Emits ONLY edges — nodes are produced by the framework-specific adapters.
 * buildGraph silently drops edges whose endpoints don't exist as nodes, so
 * over-emitting extra routes (e.g. from a project without Express) is safe.
 */
export class RouteQueriesAdapter implements Adapter {
  name = 'route-queries';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const models = readPrismaModels(this.root);
    if (models.size === 0) return { nodes: [], edges: [] };

    // Build the tableId lookup once
    const tableIdByModelLower = new Map<string, string>();
    for (const [lower, original] of models) {
      tableIdByModelLower.set(lower, nodeId('table', original));
    }

    const emitted = new Set<string>();
    const edges: GraphEdge[] = [];

    const emit = (routeId: string, tableId: string) => {
      const id = edgeId('queries', routeId, tableId);
      if (emitted.has(id)) return;
      emitted.add(id);
      edges.push({ id, source: routeId, target: tableId, relation: 'queries' });
    };

    // ── Next.js routes ────────────────────────────────────────────────────────
    for (const entry of collectNextRoutes(project, this.root)) {
      for (const tableId of modelCallsIn(entry.fn, tableIdByModelLower)) {
        emit(entry.routeId, tableId);
      }
    }

    // ── Express / Hono routes ─────────────────────────────────────────────────
    // Walk all call expressions of the http-method shape:
    //   <obj>.<method>('<path>', ...<handlers>)
    // where at least one handler arg is a function/arrow/identifier.
    // The route id is derived with the same formula Express/Hono adapters use.
    // buildGraph will drop any edge whose route node doesn't exist.
    for (const sourceFile of project.getSourceFiles()) {
      for (const call of sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expr = call.getExpression();
        if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;

        const methodName = expr.getName().toLowerCase();
        if (!EXPRESS_HONO_HTTP_METHODS.has(methodName)) continue;

        const args = call.getArguments();
        if (args.length < 2) continue;

        const pathArg = args[0].asKind(SyntaxKind.StringLiteral);
        if (!pathArg) continue;

        // At least one subsequent arg must be a handler (function/arrow/identifier)
        const handlerArgs = args.slice(1).filter((arg) => {
          const k = arg.getKind();
          return (
            k === SyntaxKind.ArrowFunction ||
            k === SyntaxKind.FunctionExpression ||
            k === SyntaxKind.Identifier
          );
        });
        if (handlerArgs.length === 0) continue;

        const path = pathArg.getLiteralValue();
        const verb = methodName === 'all' ? 'ALL' : methodName.toUpperCase();
        const routeId = nodeId('route', `${verb} ${path}`);

        for (const handlerNode of handlerArgs) {
          for (const tableId of modelCallsIn(handlerNode, tableIdByModelLower)) {
            emit(routeId, tableId);
          }
        }
      }
    }

    return { nodes: [], edges };
  }
}

/**
 * Walks descendant CallExpressions inside `node` looking for the Prisma call shape:
 *   <anything>.<modelName>.<methodName>(...)
 * Returns the set of matched table node ids.
 */
function modelCallsIn(node: Node, tableIdByModelLower: Map<string, string>): Set<string> {
  const found = new Set<string>();
  for (const call of node.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const expr = call.getExpression();
    if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;
    // shape: <something>.<model>.<method>(...)
    const modelAccess = expr.getExpression();
    if (!modelAccess.isKind(SyntaxKind.PropertyAccessExpression)) continue;
    const modelName = modelAccess.getName().toLowerCase();
    const tableId = tableIdByModelLower.get(modelName);
    if (tableId) found.add(tableId);
  }
  return found;
}
```

- [ ] **Step 6.2: Run `route-queries.test.ts` — must be GREEN**

```bash
pnpm --filter @appatlas/core test -- test/route-queries.test.ts 2>&1
```

Expected output (all pass):
```
✓ RouteQueriesAdapter – Next.js > emits a queries edge from GET /api/projects → table:project
✓ RouteQueriesAdapter – Next.js > emits a queries edge from POST /api/projects → table:project
✓ RouteQueriesAdapter – Next.js > emits no node entries (adapter is edge-only)
✓ RouteQueriesAdapter – Next.js > deduplicates edges (calling discover twice does not produce duplicates)
✓ RouteQueriesAdapter – Express > emits a queries edge from GET /users → table:user
✓ RouteQueriesAdapter – Express > does not emit queries edges for routes with no prisma calls
```

If `route:get-api-projects` doesn't match, the test's `console.log` will print the actual route IDs — use those to correct the expected id in the test (they're computed by `nodeId('route', 'GET /api/projects')` = `'route:get-api-projects'`).

- [ ] **Step 6.3: Commit**

```bash
git add packages/core/src/adapters/route-queries.ts
git commit -m "feat(core): implement RouteQueriesAdapter (queries edges for Next/Express/Hono)"
```

---

## Task 7: Register `RouteQueriesAdapter` in `scan.ts`

**Files:**
- Modify: `packages/core/src/scan.ts`

- [ ] **Step 7.1: Add the import and register the adapter**

In `packages/core/src/scan.ts`, add the import after the `DrizzleAdapter` import:

```ts
import { RouteQueriesAdapter } from './adapters/route-queries.js';
```

Then add the adapter at the **end** of the adapters array (after `DrizzleAdapter`):

```ts
  new DrizzleAdapter(root),
  // Must run after all route + table adapters so nodeIds match.
  // buildGraph drops edges with missing endpoints — safe to always include.
  new RouteQueriesAdapter(root),
```

Final `scan.ts` should look like:

```ts
// packages/core/src/scan.ts
import { createProject, type ScannerOptions } from './scanner.js';
import { NestAdapter } from './adapters/nest.js';
import { PrismaAdapter } from './adapters/prisma.js';
import { EventsAdapter } from './adapters/events.js';
import { JobsAdapter } from './adapters/jobs.js';
import { NestLifecycleAdapter } from './adapters/nest-lifecycle.js';
import { ExpressAdapter } from './adapters/express.js';
import { FastifyAdapter } from './adapters/fastify.js';
import { HonoAdapter } from './adapters/hono.js';
import { NextApiAdapter } from './adapters/next.js';
import { TypeOrmAdapter } from './adapters/typeorm.js';
import { SequelizeAdapter } from './adapters/sequelize.js';
import { DrizzleAdapter } from './adapters/drizzle.js';
import { RouteQueriesAdapter } from './adapters/route-queries.js';
import { buildGraph } from './graph-builder.js';
import type { Adapter } from './adapters/adapter.js';
import type { Graph } from './types.js';

export interface ScanOptions extends ScannerOptions {
  generatedAt?: string;
}

export function scan(root: string, options: ScanOptions = {}): Graph {
  const project = createProject(root, options);
  const adapters: Adapter[] = [
    new NestAdapter(root),
    new PrismaAdapter(root),
    new EventsAdapter(root),
    new JobsAdapter(root),
    new NestLifecycleAdapter(root),
    // Hono before Express: both match `.get('/x', handler)` shorthand, so the
    // Hono-specific adapter claims (and correctly labels) Hono-app routes first.
    new HonoAdapter(root),
    new ExpressAdapter(root),
    new FastifyAdapter(root),
    new NextApiAdapter(root),
    new TypeOrmAdapter(root),
    new SequelizeAdapter(root),
    new DrizzleAdapter(root),
    // Must run after all route + table adapters so nodeIds match.
    // buildGraph drops edges with missing endpoints — safe to always include.
    new RouteQueriesAdapter(root),
  ];

  const results = adapters.map((a) => a.discover(project));
  const nodes = results.flatMap((r) => r.nodes);
  const edges = results.flatMap((r) => r.edges);

  return buildGraph({ root, nodes, edges, generatedAt: options.generatedAt });
}
```

- [ ] **Step 7.2: Run the full test suite**

```bash
pnpm --filter @appatlas/core test 2>&1
```

Expected: `Test Files 20 passed (20)` — all existing 19 files + the new `route-queries.test.ts` green.

- [ ] **Step 7.3: Commit**

```bash
git add packages/core/src/scan.ts
git commit -m "feat(core): register RouteQueriesAdapter in scan.ts"
```

---

## Task 8: Build and end-to-end verify

**Files:** None created. Verify only.

- [ ] **Step 8.1: Build the core package**

```bash
pnpm --filter @appatlas/core build 2>&1
```

Expected: no TypeScript errors, `dist/` files updated.

- [ ] **Step 8.2: Also build CLI if needed for e2e test**

```bash
pnpm --filter @appatlas/cli build 2>&1
```

Or check if CLI has a build step:
```bash
cat packages/cli/package.json | grep -A5 '"scripts"'
```

- [ ] **Step 8.3: Run the e2e scan on the next-prisma fixture**

```bash
node packages/cli/bin/appatlas.js scan packages/core/test/fixtures/next-prisma 2>&1
```

- [ ] **Step 8.4: Print edge relations from the graph**

If the CLI doesn't print edges directly, use a quick node script:

```bash
node --input-type=module <<'EOF'
import { scan } from './packages/core/dist/scan.js';
const graph = scan('packages/core/test/fixtures/next-prisma');
console.log('=== Edges ===');
for (const e of graph.edges) {
  console.log(`${e.relation}: ${e.source} → ${e.target}`);
}
console.log('\n=== Stats ===', graph.stats);
EOF
```

Expected output to include:
```
queries: route:get-api-projects → table:project
queries: route:post-api-projects → table:project
```

- [ ] **Step 8.5: Run full core test suite one final time**

```bash
pnpm --filter @appatlas/core test 2>&1
```

Expected: All 20 test files, all tests pass.

- [ ] **Step 8.6: Final commit**

```bash
git add -p   # review changes
git commit -m "feat(core): link function-based route handlers (Next/Express/Hono) to DB tables via queries edges"
```

---

## Self-Review Checklist

### Spec coverage

| Spec requirement | Task |
|---|---|
| Step 1: Extract `readPrismaModels` | Task 1 |
| Step 1: Update `PrismaAdapter` to use it | Task 1 |
| Step 2: Extract `collectNextRoutes` | Task 2 |
| Step 2: Refactor `NextApiAdapter` to use it — byte-identical output | Task 2 |
| Step 2: Run next tests — must stay green | Task 2, Step 2.4 |
| Step 3: `RouteQueriesAdapter` — emits only edges | Task 6 |
| Step 3: Next handler scanning via `collectNextRoutes` | Task 6, Step 6.1 |
| Step 3: Express/Hono route scanning with `modelCallsIn` | Task 6, Step 6.1 |
| Step 3: Edge deduplication | Task 6 (emitted Set) |
| Step 3: Register in `scan.ts` | Task 7 |
| Step 3: Fixture `next-prisma` | Task 3 |
| Step 3: Write `route-queries.test.ts` | Task 5 |
| Step 3: Confirm FAIL first (RED phase) | Task 5, Step 5.2 |
| Step 3: Express fixture modification | Task 4 |
| Step 3: Express fixture test assertions | Task 5 |
| Verify: full suite green | Task 8, Step 8.5 |
| Verify: build clean | Task 8, Step 8.1 |
| Verify: e2e scan with edge output | Task 8, Steps 8.3–8.4 |
| Commit message exact | Task 8, Step 8.6 |

### Placeholder scan

No placeholders, TBD, or vague instructions found. All code blocks are complete.

### Type consistency

- `NextRouteEntry.fn` is `Node` (from `ts-morph`) — used in `modelCallsIn(entry.fn, ...)` in `route-queries.ts` — consistent.
- `readPrismaModels` returns `Map<string, string>` — consumed identically in `prisma.ts` and `route-queries.ts`.
- `edgeId('queries', routeId, tableId)` matches EdgeType `'queries'` in `types.ts` — confirmed.
- `nodeId('route', ...)` / `nodeId('table', ...)` match NodeType values in `types.ts` — confirmed.
- Express fixture route count: currently 3, stays 3 after modification (call added inside existing handler body, not as new `app.get(...)` call) — confirmed.
