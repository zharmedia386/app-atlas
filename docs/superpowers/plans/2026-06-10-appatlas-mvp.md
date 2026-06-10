# AppAtlas MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Statically scan a NestJS+Prisma repo and serve an interactive local React Flow dashboard of its architecture (routes, controllers, services, tables).

**Architecture:** pnpm monorepo, 3 packages. `@appatlas/core` is a pure engine (paths in → `Graph` out) using ts-morph adapters. `appatlas` CLI orchestrates core, writes `graph.json`, and runs a zero-dep Node http server. `@appatlas/dashboard` is a Vite React SPA that renders `graph.json`.

**Tech Stack:** Node 22, pnpm 10, TypeScript (ESM, 2-space), ts-morph, Vitest, commander, node:http, React, React Flow, dagre, Vite.

**Spec:** `docs/superpowers/specs/2026-06-10-appatlas-mvp-design.md`

---

## File Structure

```
app-atlas/
  pnpm-workspace.yaml
  package.json                        # workspace root, shared scripts
  tsconfig.base.json                  # shared TS config
  packages/
    core/
      package.json                    # @appatlas/core
      tsconfig.json
      vitest.config.ts
      src/
        types.ts                      # Graph/Node/Edge schema (single source of truth)
        ids.ts                        # stable kebab id helpers
        graph-builder.ts              # dedup, validate, stats, source loc
        scanner.ts                    # ts-morph Project loader
        adapters/
          adapter.ts                  # Adapter interface
          nest.ts                     # NestAdapter
          prisma.ts                   # PrismaAdapter
        scan.ts                       # public scan() orchestrator
        index.ts                      # package exports
      test/
        fixtures/nest-basic/          # sample Nest+Prisma app
        graph-builder.test.ts
        nest.test.ts
        prisma.test.ts
        scan.test.ts
    cli/
      package.json                    # appatlas (bin)
      tsconfig.json
      bin/appatlas.js                 # shebang entry → dist
      src/
        index.ts                      # commander program
        commands/scan.ts
        commands/serve.ts
        config.ts                     # load appatlas.config.ts + defaults
        server.ts                     # node:http server
      test/
        scan.smoke.test.ts
    dashboard/
      package.json                    # @appatlas/dashboard
      tsconfig.json
      vite.config.ts
      index.html
      src/
        main.tsx
        App.tsx
        api.ts                        # fetch /api/graph, /api/source
        layout.ts                     # dagre auto-layout
        components/
          Overview.tsx
          ArchitectureGraph.tsx
          SourcePanel.tsx
        types.ts                      # re-export of core schema (copied)
```

---

## Task 0: Monorepo scaffold

**Files:**
- Create: `pnpm-workspace.yaml`, `package.json`, `tsconfig.base.json`

- [ ] **Step 1: Create workspace file**

Create `pnpm-workspace.yaml`:

```yaml
packages:
  - 'packages/*'
```

- [ ] **Step 2: Create root package.json**

Create `package.json`:

```json
{
  "name": "appatlas-monorepo",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "build": "pnpm -r build",
    "test": "pnpm -r test"
  }
}
```

- [ ] **Step 3: Create shared tsconfig**

Create `tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "declaration": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "outDir": "dist",
    "rootDir": "src"
  }
}
```

- [ ] **Step 4: Commit**

```bash
git add pnpm-workspace.yaml package.json tsconfig.base.json
git commit -m "chore: scaffold pnpm monorepo"
```

---

## Task 1: Core package + graph schema types

**Files:**
- Create: `packages/core/package.json`, `packages/core/tsconfig.json`, `packages/core/vitest.config.ts`, `packages/core/src/types.ts`, `packages/core/src/index.ts`

- [ ] **Step 1: Create core package.json**

Create `packages/core/package.json`:

```json
{
  "name": "@appatlas/core",
  "version": "0.1.0",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "exports": { ".": { "import": "./dist/index.js", "types": "./dist/index.d.ts" } },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest run"
  },
  "dependencies": { "ts-morph": "^24.0.0" },
  "devDependencies": { "typescript": "^5.6.0", "vitest": "^2.1.0" }
}
```

- [ ] **Step 2: Create core tsconfig**

Create `packages/core/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "dist", "rootDir": "src" },
  "include": ["src"]
}
```

- [ ] **Step 3: Create vitest config**

Create `packages/core/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['test/**/*.test.ts'] },
});
```

- [ ] **Step 4: Write the schema types**

Create `packages/core/src/types.ts`:

```ts
export type NodeType = 'route' | 'controller' | 'service' | 'table';
export type EdgeType = 'routesTo' | 'dependsOn' | 'calls' | 'queries';

export interface GraphNode {
  id: string;
  type: NodeType;
  name: string;
  file?: string;
  line?: number;
  meta?: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  relation: EdgeType;
}

export interface Graph {
  version: string;
  generatedAt: string;
  root: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: Record<NodeType, number>;
}

export interface DiscoverResult {
  nodes: GraphNode[];
  edges: GraphEdge[];
}
```

- [ ] **Step 5: Create index exports**

Create `packages/core/src/index.ts`:

```ts
export * from './types.js';
```

- [ ] **Step 6: Install and verify build**

Run: `pnpm install && pnpm --filter @appatlas/core build`
Expected: builds, emits `dist/index.js` + `dist/types.d.ts`, no errors.

- [ ] **Step 7: Commit**

```bash
git add packages/core
git commit -m "feat(core): package scaffold and graph schema types"
```

---

## Task 2: ID helpers

**Files:**
- Create: `packages/core/src/ids.ts`, `packages/core/test/ids.test.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/core/test/ids.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { nodeId, edgeId } from '../src/ids.js';

describe('nodeId', () => {
  it('kebab-cases name and prefixes with type', () => {
    expect(nodeId('controller', 'UsersController')).toBe('controller:users-controller');
    expect(nodeId('service', 'NotificationService')).toBe('service:notification-service');
  });
  it('handles route names with verb and path', () => {
    expect(nodeId('route', 'GET /users/:id')).toBe('route:get-users-id');
  });
});

describe('edgeId', () => {
  it('combines relation, source, target', () => {
    expect(edgeId('dependsOn', 'a', 'b')).toBe('dependsOn:a->b');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @appatlas/core test`
Expected: FAIL — cannot find module `../src/ids.js`.

- [ ] **Step 3: Implement ids**

Create `packages/core/src/ids.ts`:

```ts
import type { NodeType, EdgeType } from './types.js';

export function kebab(input: string): string {
  return input
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/\s+/g, '-');
}

export function nodeId(type: NodeType, name: string): string {
  return `${type}:${kebab(name)}`;
}

export function edgeId(relation: EdgeType, source: string, target: string): string {
  return `${relation}:${source}->${target}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @appatlas/core test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/ids.ts packages/core/test/ids.test.ts
git commit -m "feat(core): stable id helpers"
```

---

## Task 3: GraphBuilder

**Files:**
- Create: `packages/core/src/graph-builder.ts`, `packages/core/test/graph-builder.test.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/core/test/graph-builder.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { buildGraph } from '../src/graph-builder.js';
import type { GraphNode, GraphEdge } from '../src/types.js';

const nodes: GraphNode[] = [
  { id: 'controller:users-controller', type: 'controller', name: 'UsersController' },
  { id: 'controller:users-controller', type: 'controller', name: 'UsersController' }, // dup
  { id: 'service:users-service', type: 'service', name: 'UsersService' },
];
const edges: GraphEdge[] = [
  { id: 'e1', source: 'controller:users-controller', target: 'service:users-service', relation: 'dependsOn' },
  { id: 'e2', source: 'controller:users-controller', target: 'service:missing', relation: 'dependsOn' }, // dangling
];

describe('buildGraph', () => {
  it('dedupes nodes by id', () => {
    const g = buildGraph({ root: '/r', nodes, edges });
    expect(g.nodes).toHaveLength(2);
  });
  it('drops edges with missing endpoints', () => {
    const g = buildGraph({ root: '/r', nodes, edges });
    expect(g.edges).toHaveLength(1);
    expect(g.edges[0].id).toBe('e1');
  });
  it('computes stats per node type', () => {
    const g = buildGraph({ root: '/r', nodes, edges });
    expect(g.stats.controller).toBe(1);
    expect(g.stats.service).toBe(1);
    expect(g.stats.route).toBe(0);
    expect(g.stats.table).toBe(0);
  });
  it('sets version and root', () => {
    const g = buildGraph({ root: '/r', nodes, edges });
    expect(g.version).toBe('0.1.0');
    expect(g.root).toBe('/r');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @appatlas/core test`
Expected: FAIL — cannot find `../src/graph-builder.js`.

- [ ] **Step 3: Implement graph builder**

Create `packages/core/src/graph-builder.ts`:

```ts
import type { Graph, GraphNode, GraphEdge, NodeType } from './types.js';

const VERSION = '0.1.0';
const NODE_TYPES: NodeType[] = ['route', 'controller', 'service', 'table'];

export interface BuildInput {
  root: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  generatedAt?: string;
}

export function buildGraph(input: BuildInput): Graph {
  const byId = new Map<string, GraphNode>();
  for (const n of input.nodes) {
    if (!byId.has(n.id)) byId.set(n.id, n);
  }
  const nodes = [...byId.values()];

  const edgeById = new Map<string, GraphEdge>();
  for (const e of input.edges) {
    if (byId.has(e.source) && byId.has(e.target) && !edgeById.has(e.id)) {
      edgeById.set(e.id, e);
    }
  }
  const edges = [...edgeById.values()];

  const stats = Object.fromEntries(NODE_TYPES.map((t) => [t, 0])) as Record<NodeType, number>;
  for (const n of nodes) stats[n.type]++;

  return {
    version: VERSION,
    generatedAt: input.generatedAt ?? new Date(0).toISOString(),
    root: input.root,
    nodes,
    edges,
    stats,
  };
}
```

Note: `generatedAt` defaults to epoch for deterministic tests; the CLI overrides it with the real timestamp at scan time.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @appatlas/core test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/graph-builder.ts packages/core/test/graph-builder.test.ts
git commit -m "feat(core): graph builder with dedup, validation, stats"
```

---

## Task 4: Scanner (ts-morph project loader)

**Files:**
- Create: `packages/core/src/scanner.ts`, `packages/core/test/fixtures/nest-basic/` (fixture app), `packages/core/test/scanner.test.ts`

- [ ] **Step 1: Create the fixture Nest+Prisma app**

Create `packages/core/test/fixtures/nest-basic/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "strict": true
  },
  "include": ["src"]
}
```

Create `packages/core/test/fixtures/nest-basic/prisma/schema.prisma`:

```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

model User {
  id    Int    @id @default(autoincrement())
  email String @unique
}

model Post {
  id     Int @id @default(autoincrement())
  userId Int
}
```

Create `packages/core/test/fixtures/nest-basic/src/prisma.service.ts`:

```ts
import { Injectable } from '@nestjs/common';

@Injectable()
export class PrismaService {
  user = { findUnique: (_: unknown) => null, findMany: () => [] };
  post = { findMany: () => [] };
}
```

Create `packages/core/test/fixtures/nest-basic/src/users.service.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findOne(id: number) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  list() {
    return this.prisma.user.findMany();
  }
}
```

Create `packages/core/test/fixtures/nest-basic/src/users.controller.ts`:

```ts
import { Controller, Get, Post } from '@nestjs/common';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get(':id')
  findOne() {
    return this.usersService.findOne(1);
  }

  @Post()
  create() {
    return 'created';
  }
}
```

Note: `@nestjs/common` is not installed in the fixture; ts-morph parses syntactically without type-checking dependencies, so decorator detection works regardless.

- [ ] **Step 2: Write the failing test**

Create `packages/core/test/scanner.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/nest-basic');

describe('createProject', () => {
  it('loads source files from the fixture', () => {
    const project = createProject(root);
    const paths = project.getSourceFiles().map((f) => f.getBaseName());
    expect(paths).toContain('users.controller.ts');
    expect(paths).toContain('users.service.ts');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `pnpm --filter @appatlas/core test`
Expected: FAIL — cannot find `../src/scanner.js`.

- [ ] **Step 4: Implement scanner**

Create `packages/core/src/scanner.ts`:

```ts
import { Project } from 'ts-morph';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export interface ScannerOptions {
  include?: string[];
  exclude?: string[];
}

const DEFAULT_INCLUDE = ['src/**/*.ts'];
const DEFAULT_EXCLUDE = ['**/node_modules/**', '**/dist/**', '**/*.d.ts'];

export function createProject(root: string, options: ScannerOptions = {}): Project {
  const tsConfigFilePath = join(root, 'tsconfig.json');
  const useTsConfig = existsSync(tsConfigFilePath);

  const project = new Project({
    ...(useTsConfig ? { tsConfigFilePath } : {}),
    skipAddingFilesFromTsConfig: !useTsConfig ? true : false,
    compilerOptions: { allowJs: false },
  });

  if (!useTsConfig) {
    const include = (options.include ?? DEFAULT_INCLUDE).map((g) => join(root, g));
    project.addSourceFilesAtPaths(include);
  }

  const exclude = options.exclude ?? DEFAULT_EXCLUDE;
  for (const sf of project.getSourceFiles()) {
    const p = sf.getFilePath();
    if (exclude.some((g) => matchGlobSuffix(p, g))) project.removeSourceFile(sf);
  }
  return project;
}

function matchGlobSuffix(filePath: string, glob: string): boolean {
  const needle = glob.replace(/\*\*/g, '').replace(/\*/g, '').replace(/\/\//g, '/');
  return needle.length > 1 && filePath.includes(needle.replace(/\/$/, ''));
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm --filter @appatlas/core test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/core/src/scanner.ts packages/core/test/fixtures packages/core/test/scanner.test.ts
git commit -m "feat(core): ts-morph project loader + Nest/Prisma fixture"
```

---

## Task 5: Adapter interface + NestAdapter (controllers & routes)

**Files:**
- Create: `packages/core/src/adapters/adapter.ts`, `packages/core/src/adapters/nest.ts`, `packages/core/test/nest.test.ts`

- [ ] **Step 1: Write the failing test (controllers + routes)**

Create `packages/core/test/nest.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { NestAdapter } from '../src/adapters/nest.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/nest-basic');

function run() {
  const project = createProject(root);
  return new NestAdapter(root).discover(project);
}

describe('NestAdapter controllers & routes', () => {
  it('finds the controller node', () => {
    const { nodes } = run();
    const ctrl = nodes.find((n) => n.id === 'controller:users-controller');
    expect(ctrl).toBeDefined();
    expect(ctrl?.type).toBe('controller');
  });
  it('creates route nodes with method and full path', () => {
    const { nodes } = run();
    const routes = nodes.filter((n) => n.type === 'route');
    const get = routes.find((r) => r.meta?.method === 'GET');
    expect(get?.meta?.path).toBe('/users/:id');
    const post = routes.find((r) => r.meta?.method === 'POST');
    expect(post?.meta?.path).toBe('/users');
  });
  it('links routes to their controller with routesTo', () => {
    const { edges } = run();
    const routesTo = edges.filter((e) => e.relation === 'routesTo');
    expect(routesTo).toHaveLength(2);
    expect(routesTo.every((e) => e.target === 'controller:users-controller')).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @appatlas/core test`
Expected: FAIL — cannot find `../src/adapters/nest.js`.

- [ ] **Step 3: Define the adapter interface**

Create `packages/core/src/adapters/adapter.ts`:

```ts
import type { Project } from 'ts-morph';
import type { DiscoverResult } from '../types.js';

export interface Adapter {
  name: string;
  discover(project: Project): DiscoverResult;
}
```

- [ ] **Step 4: Implement NestAdapter controllers + routes**

Create `packages/core/src/adapters/nest.ts`:

```ts
import { type Project, type ClassDeclaration, SyntaxKind } from 'ts-morph';
import { relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';

const HTTP_DECORATORS: Record<string, string> = {
  Get: 'GET', Post: 'POST', Put: 'PUT', Patch: 'PATCH', Delete: 'DELETE',
};

export class NestAdapter implements Adapter {
  name = 'nest';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];

    for (const cls of project.getSourceFiles().flatMap((f) => f.getClasses())) {
      const controllerDec = cls.getDecorator('Controller');
      if (controllerDec) {
        this.collectController(cls, controllerDec, nodes, edges);
      }
    }
    return { nodes, edges };
  }

  private collectController(
    cls: ClassDeclaration,
    controllerDec: ReturnType<ClassDeclaration['getDecorator']> & object,
    nodes: GraphNode[],
    edges: GraphEdge[],
  ): void {
    const name = cls.getName() ?? 'AnonymousController';
    const ctrlId = nodeId('controller', name);
    nodes.push({
      id: ctrlId,
      type: 'controller',
      name,
      file: this.rel(cls),
      line: cls.getStartLineNumber(),
    });

    const prefix = decoratorStringArg(controllerDec) ?? '';
    for (const method of cls.getMethods()) {
      for (const dec of method.getDecorators()) {
        const verb = HTTP_DECORATORS[dec.getName()];
        if (!verb) continue;
        const sub = decoratorStringArg(dec) ?? '';
        const path = joinPath(prefix, sub);
        const routeName = `${verb} ${path}`;
        const routeId = nodeId('route', routeName);
        nodes.push({
          id: routeId,
          type: 'route',
          name: routeName,
          file: this.rel(method.getSourceFile()),
          line: method.getStartLineNumber(),
          meta: { method: verb, path, handler: `${name}.${method.getName()}` },
        });
        edges.push({
          id: edgeId('routesTo', routeId, ctrlId),
          source: routeId,
          target: ctrlId,
          relation: 'routesTo',
        });
      }
    }
  }

  private rel(node: { getSourceFile?: () => { getFilePath(): string }; getFilePath?: () => string }): string {
    const fp = 'getFilePath' in node && node.getFilePath ? node.getFilePath() : node.getSourceFile!().getFilePath();
    return relative(this.root, fp);
  }
}

function decoratorStringArg(dec: { getArguments(): { asKind(k: SyntaxKind): { getLiteralValue(): string } | undefined }[] }): string | undefined {
  const arg = dec.getArguments()[0];
  return arg?.asKind(SyntaxKind.StringLiteral)?.getLiteralValue();
}

function joinPath(prefix: string, sub: string): string {
  const a = prefix.replace(/^\/|\/$/g, '');
  const b = sub.replace(/^\/|\/$/g, '');
  const joined = [a, b].filter(Boolean).join('/');
  return '/' + joined;
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm --filter @appatlas/core test`
Expected: PASS (nest controller + route tests green).

- [ ] **Step 6: Commit**

```bash
git add packages/core/src/adapters packages/core/test/nest.test.ts
git commit -m "feat(core): NestAdapter discovers controllers and routes"
```

---

## Task 6: NestAdapter services + DI edges

**Files:**
- Modify: `packages/core/src/adapters/nest.ts`
- Modify: `packages/core/test/nest.test.ts`

- [ ] **Step 1: Add the failing test (services + DI)**

Append to `packages/core/test/nest.test.ts`:

```ts
describe('NestAdapter services & DI', () => {
  it('finds @Injectable services', () => {
    const { nodes } = run();
    expect(nodes.find((n) => n.id === 'service:users-service')).toBeDefined();
    expect(nodes.find((n) => n.id === 'service:prisma-service')).toBeDefined();
  });
  it('creates dependsOn edges from constructor injection', () => {
    const { edges } = run();
    const dep = edges.find(
      (e) => e.relation === 'dependsOn' &&
        e.source === 'controller:users-controller' &&
        e.target === 'service:users-service',
    );
    expect(dep).toBeDefined();
    const dep2 = edges.find(
      (e) => e.relation === 'dependsOn' &&
        e.source === 'service:users-service' &&
        e.target === 'service:prisma-service',
    );
    expect(dep2).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @appatlas/core test`
Expected: FAIL — no service nodes / dependsOn edges yet.

- [ ] **Step 3: Implement services + DI in NestAdapter**

In `packages/core/src/adapters/nest.ts`, replace the `discover` method body so it collects controllers and services in one pass, builds a class→nodeId map, then resolves DI. Replace the existing `discover` method with:

```ts
  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];
    const classNodeId = new Map<string, string>(); // class name -> node id
    const injectables: { cls: ClassDeclaration; id: string }[] = [];

    const classes = project.getSourceFiles().flatMap((f) => f.getClasses());

    for (const cls of classes) {
      const name = cls.getName();
      if (!name) continue;
      if (cls.getDecorator('Controller')) {
        const dec = cls.getDecorator('Controller')!;
        this.collectController(cls, dec, nodes, edges);
        classNodeId.set(name, nodeId('controller', name));
        injectables.push({ cls, id: nodeId('controller', name) });
      } else if (cls.getDecorator('Injectable')) {
        const id = nodeId('service', name);
        nodes.push({ id, type: 'service', name, file: this.rel(cls), line: cls.getStartLineNumber() });
        classNodeId.set(name, id);
        injectables.push({ cls, id });
      }
    }

    for (const { cls, id } of injectables) {
      const ctor = cls.getConstructors()[0];
      if (!ctor) continue;
      for (const param of ctor.getParameters()) {
        const typeName = param.getType().getSymbol()?.getName()
          ?? param.getTypeNode()?.getText();
        if (!typeName) continue;
        const target = classNodeId.get(typeName);
        if (!target || target === id) continue;
        edges.push({ id: edgeId('dependsOn', id, target), source: id, target, relation: 'dependsOn' });
      }
    }

    return { nodes, edges };
  }
```

Note: `getType().getSymbol()?.getName()` resolves the declared class name without needing the package installed; `getTypeNode()?.getText()` is the fallback when type resolution is unavailable.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @appatlas/core test`
Expected: PASS (all nest tests green).

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/adapters/nest.ts packages/core/test/nest.test.ts
git commit -m "feat(core): NestAdapter discovers services and DI dependencies"
```

---

## Task 7: PrismaAdapter

**Files:**
- Create: `packages/core/src/adapters/prisma.ts`, `packages/core/test/prisma.test.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/core/test/prisma.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { PrismaAdapter } from '../src/adapters/prisma.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/nest-basic');

function run() {
  const project = createProject(root);
  return new PrismaAdapter(root).discover(project);
}

describe('PrismaAdapter', () => {
  it('creates table nodes from schema.prisma models', () => {
    const { nodes } = run();
    expect(nodes.find((n) => n.id === 'table:user')).toBeDefined();
    expect(nodes.find((n) => n.id === 'table:post')).toBeDefined();
  });
  it('creates queries edges from prisma.<model>.<method>() calls', () => {
    const { edges } = run();
    const q = edges.find(
      (e) => e.relation === 'queries' &&
        e.source === 'service:users-service' &&
        e.target === 'table:user',
    );
    expect(q).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @appatlas/core test`
Expected: FAIL — cannot find `../src/adapters/prisma.js`.

- [ ] **Step 3: Implement PrismaAdapter**

Create `packages/core/src/adapters/prisma.ts`:

```ts
import { type Project, SyntaxKind } from 'ts-morph';
import { readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';

export class PrismaAdapter implements Adapter {
  name = 'prisma';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];

    const models = this.readModels(); // lowercased model name -> table node id
    for (const [lower, original] of models) {
      nodes.push({ id: nodeId('table', original), type: 'table', name: original, meta: { model: original } });
      models.set(lower, original);
    }
    const tableIdByModelLower = new Map(
      [...models].map(([lower, original]) => [lower, nodeId('table', original)]),
    );

    for (const cls of project.getSourceFiles().flatMap((f) => f.getClasses())) {
      const name = cls.getName();
      if (!name || !cls.getDecorator('Injectable')) continue;
      const serviceId = nodeId('service', name);

      for (const call of cls.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expr = call.getExpression();
        if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;
        // shape: <something>.<model>.<method>
        const modelAccess = expr.getExpression(); // <something>.<model>
        if (!modelAccess.isKind(SyntaxKind.PropertyAccessExpression)) continue;
        const modelName = modelAccess.getName().toLowerCase();
        const tableId = tableIdByModelLower.get(modelName);
        if (!tableId) continue;
        edges.push({ id: edgeId('queries', serviceId, tableId), source: serviceId, target: tableId, relation: 'queries' });
      }
    }

    return { nodes, edges };
  }

  private readModels(): Map<string, string> {
    const out = new Map<string, string>();
    const schemaPath = join(this.root, 'prisma/schema.prisma');
    if (!existsSync(schemaPath)) return out;
    const text = readFileSync(schemaPath, 'utf8');
    const re = /^\s*model\s+(\w+)\s*\{/gm;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) out.set(m[1].toLowerCase(), m[1]);
    return out;
  }

  // kept for symmetry; not used directly but documents path handling intent
  private rel(filePath: string): string {
    return relative(this.root, filePath);
  }
}
```

Note: edge dedup is handled later by `buildGraph`, so repeated `prisma.user.*` calls collapse to one `queries` edge.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @appatlas/core test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/adapters/prisma.ts packages/core/test/prisma.test.ts
git commit -m "feat(core): PrismaAdapter discovers tables and query edges"
```

---

## Task 8: scan() orchestrator + exports

**Files:**
- Create: `packages/core/src/scan.ts`, `packages/core/test/scan.test.ts`
- Modify: `packages/core/src/index.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/core/test/scan.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { scan } from '../src/scan.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/nest-basic');

describe('scan', () => {
  it('produces a full graph from a Nest+Prisma project', () => {
    const g = scan(root);
    expect(g.stats.controller).toBe(1);
    expect(g.stats.service).toBe(2);
    expect(g.stats.table).toBe(2);
    expect(g.stats.route).toBe(2);
  });
  it('includes cross-adapter edges (routesTo, dependsOn, queries)', () => {
    const g = scan(root);
    const rels = new Set(g.edges.map((e) => e.relation));
    expect(rels.has('routesTo')).toBe(true);
    expect(rels.has('dependsOn')).toBe(true);
    expect(rels.has('queries')).toBe(true);
  });
  it('drops no valid edges (all endpoints exist)', () => {
    const g = scan(root);
    const ids = new Set(g.nodes.map((n) => n.id));
    expect(g.edges.every((e) => ids.has(e.source) && ids.has(e.target))).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @appatlas/core test`
Expected: FAIL — cannot find `../src/scan.js`.

- [ ] **Step 3: Implement scan orchestrator**

Create `packages/core/src/scan.ts`:

```ts
import { createProject, type ScannerOptions } from './scanner.js';
import { NestAdapter } from './adapters/nest.js';
import { PrismaAdapter } from './adapters/prisma.js';
import { buildGraph } from './graph-builder.js';
import type { Adapter } from './adapters/adapter.js';
import type { Graph } from './types.js';

export interface ScanOptions extends ScannerOptions {
  generatedAt?: string;
}

export function scan(root: string, options: ScanOptions = {}): Graph {
  const project = createProject(root, options);
  const adapters: Adapter[] = [new NestAdapter(root), new PrismaAdapter(root)];

  const nodes = adapters.flatMap((a) => a.discover(project).nodes);
  const edges = adapters.flatMap((a) => a.discover(project).edges);

  return buildGraph({ root, nodes, edges, generatedAt: options.generatedAt });
}
```

Note: each adapter's `discover` is called once per node/edge collection for clarity; if profiling later shows this matters, cache the `DiscoverResult` per adapter. YAGNI for MVP scale.

- [ ] **Step 4: Update index exports**

Replace `packages/core/src/index.ts`:

```ts
export * from './types.js';
export { scan } from './scan.js';
export type { ScanOptions } from './scan.js';
export { buildGraph } from './graph-builder.js';
```

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm --filter @appatlas/core test`
Expected: PASS (all core tests green).

- [ ] **Step 6: Commit**

```bash
git add packages/core/src/scan.ts packages/core/src/index.ts packages/core/test/scan.test.ts
git commit -m "feat(core): scan() orchestrator combining adapters"
```

---

## Task 9: CLI scaffold + `scan` command

**Files:**
- Create: `packages/cli/package.json`, `packages/cli/tsconfig.json`, `packages/cli/bin/appatlas.js`, `packages/cli/src/index.ts`, `packages/cli/src/config.ts`, `packages/cli/src/commands/scan.ts`, `packages/cli/test/scan.smoke.test.ts`

- [ ] **Step 1: Create cli package.json**

Create `packages/cli/package.json`:

```json
{
  "name": "appatlas",
  "version": "0.1.0",
  "type": "module",
  "bin": { "appatlas": "bin/appatlas.js" },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest run",
    "dev": "tsx src/index.ts"
  },
  "dependencies": {
    "@appatlas/core": "workspace:*",
    "commander": "^12.1.0"
  },
  "devDependencies": {
    "typescript": "^5.6.0",
    "vitest": "^2.1.0",
    "tsx": "^4.19.0"
  }
}
```

- [ ] **Step 2: Create cli tsconfig**

Create `packages/cli/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "dist", "rootDir": "src" },
  "include": ["src"]
}
```

- [ ] **Step 3: Create config loader**

Create `packages/cli/src/config.ts`:

```ts
import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export interface AppAtlasConfig {
  include: string[];
  exclude: string[];
  route: string;
  outDir: string;
}

const DEFAULTS: AppAtlasConfig = {
  include: ['src/**/*.ts'],
  exclude: ['**/node_modules/**', '**/dist/**', '**/*.d.ts'],
  route: '/_appatlas',
  outDir: '.appatlas',
};

export async function loadConfig(root: string): Promise<AppAtlasConfig> {
  for (const name of ['appatlas.config.ts', 'appatlas.config.js', 'appatlas.config.mjs']) {
    const p = join(root, name);
    if (existsSync(p)) {
      const mod = await import(pathToFileURL(p).href);
      return { ...DEFAULTS, ...(mod.default ?? mod) };
    }
  }
  return { ...DEFAULTS };
}
```

- [ ] **Step 4: Create scan command**

Create `packages/cli/src/commands/scan.ts`:

```ts
import { scan } from '@appatlas/core';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadConfig } from '../config.js';

export async function runScan(pathArg: string): Promise<string> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);
  const graph = scan(root, {
    include: config.include,
    exclude: config.exclude,
    generatedAt: new Date().toISOString(),
  });
  const outDir = join(root, config.outDir);
  mkdirSync(outDir, { recursive: true });
  const outFile = join(outDir, 'graph.json');
  writeFileSync(outFile, JSON.stringify(graph, null, 2), 'utf8');
  console.log(
    `AppAtlas scanned ${root}\n  ${graph.nodes.length} nodes, ${graph.edges.length} edges -> ${outFile}`,
  );
  return outFile;
}
```

- [ ] **Step 5: Create commander program**

Create `packages/cli/src/index.ts`:

```ts
import { Command } from 'commander';
import { runScan } from './commands/scan.js';
import { runServe } from './commands/serve.js';

const program = new Command();
program.name('appatlas').description('Architecture observability for JS/TS apps').version('0.1.0');

program
  .command('scan')
  .argument('[path]', 'project root to scan', '.')
  .action(async (path: string) => {
    await runScan(path);
  });

program
  .command('serve')
  .argument('[path]', 'project root', '.')
  .option('-p, --port <port>', 'port', '3000')
  .option('-h, --host <host>', 'host', '127.0.0.1')
  .action(async (path: string, opts: { port: string; host: string }) => {
    await runServe(path, { port: Number(opts.port), host: opts.host });
  });

program.parseAsync();
```

Note: `serve` command + `runServe` are implemented in Task 10; this import is satisfied there. Implement Task 10 before running the CLI end-to-end.

- [ ] **Step 6: Create bin entry**

Create `packages/cli/bin/appatlas.js`:

```js
#!/usr/bin/env node
import '../dist/index.js';
```

- [ ] **Step 7: Write the smoke test**

Create `packages/cli/test/scan.smoke.test.ts`:

```ts
import { describe, it, expect, afterAll } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync, rmSync } from 'node:fs';
import { runScan } from '../src/commands/scan.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = join(here, '../../core/test/fixtures/nest-basic');

afterAll(() => rmSync(join(fixture, '.appatlas'), { recursive: true, force: true }));

describe('runScan', () => {
  it('writes a structurally valid graph.json', async () => {
    const out = await runScan(fixture);
    const graph = JSON.parse(readFileSync(out, 'utf8'));
    expect(graph.version).toBe('0.1.0');
    expect(Array.isArray(graph.nodes)).toBe(true);
    expect(graph.nodes.length).toBeGreaterThan(0);
    expect(graph.edges.length).toBeGreaterThan(0);
    expect(graph.stats.controller).toBe(1);
  });
});
```

- [ ] **Step 8: Install, then comment out the serve import temporarily to test scan**

Run: `pnpm install`

To run the smoke test before Task 10 exists, temporarily comment the `serve` import and command block in `src/index.ts`. The smoke test imports `runScan` directly and does not need `serve`. Re-enable after Task 10.

Run: `pnpm --filter appatlas test`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add packages/cli
git commit -m "feat(cli): scan command writes graph.json"
```

---

## Task 10: CLI `serve` + node http server

**Files:**
- Create: `packages/cli/src/server.ts`, `packages/cli/src/commands/serve.ts`, `packages/cli/test/server.test.ts`

- [ ] **Step 1: Write the failing test (source guard + graph endpoint)**

Create `packages/cli/test/server.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { resolveSafeSource } from '../src/server.js';

describe('resolveSafeSource', () => {
  it('resolves a file inside root', () => {
    const r = resolveSafeSource('/proj', 'src/a.ts');
    expect(r).toBe('/proj/src/a.ts');
  });
  it('rejects path traversal outside root', () => {
    expect(() => resolveSafeSource('/proj', '../../etc/passwd')).toThrow();
  });
  it('rejects absolute paths escaping root', () => {
    expect(() => resolveSafeSource('/proj', '/etc/passwd')).toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter appatlas test`
Expected: FAIL — cannot find `../src/server.js`.

- [ ] **Step 3: Implement server**

Create `packages/cli/src/server.ts`:

```ts
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve, extname, relative, isAbsolute } from 'node:path';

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

export function createDashboardServer(config: ServerConfig) {
  return createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', `http://${config.host}:${config.port}`);
    const path = url.pathname;

    if (path === '/api/graph') return sendGraph(res, config);
    if (path === '/api/source') return sendSource(res, config, url);
    return sendStatic(res, config, path);
  });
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

function sendSource(res: ServerResponse, config: ServerConfig, url: URL): void {
  const file = url.searchParams.get('file') ?? '';
  const line = Number(url.searchParams.get('line') ?? '0');
  try {
    const abs = resolveSafeSource(config.root, file);
    if (!existsSync(abs)) throw new Error('not found');
    const lines = readFileSync(abs, 'utf8').split('\n');
    const from = Math.max(0, line - 6);
    const to = Math.min(lines.length, line + 5);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ file, from: from + 1, snippet: lines.slice(from, to).join('\n') }));
  } catch {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'invalid source request' }));
  }
}

function sendStatic(res: ServerResponse, config: ServerConfig, path: string): void {
  let rel = path === '/' || path === config.route || path === `${config.route}/` ? '/index.html' : path;
  if (rel.startsWith(config.route)) rel = rel.slice(config.route.length) || '/index.html';
  const file = join(config.dashboardDir, rel);
  if (!existsSync(file) || !relative(config.dashboardDir, file).startsWith('') || relative(config.dashboardDir, file).startsWith('..')) {
    // SPA fallback to index.html
    const index = join(config.dashboardDir, 'index.html');
    if (existsSync(index)) {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(readFileSync(index));
      return;
    }
    res.writeHead(404); res.end('Not found'); return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter appatlas test`
Expected: PASS (resolveSafeSource tests green).

- [ ] **Step 5: Implement serve command**

Create `packages/cli/src/commands/serve.ts`:

```ts
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { loadConfig } from '../config.js';
import { createDashboardServer } from '../server.js';

const here = dirname(fileURLToPath(import.meta.url));

export async function runServe(pathArg: string, opts: { port: number; host: string }): Promise<void> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);
  const graphFile = join(root, config.outDir, 'graph.json');
  // dashboard dist is shipped inside the cli package at dist/../dashboard
  const dashboardDir = join(here, '..', 'dashboard');

  if (!existsSync(graphFile)) {
    console.log('No graph found. Run `appatlas scan` first.');
  }

  const server = createDashboardServer({
    root, graphFile, dashboardDir, route: config.route, host: opts.host, port: opts.port,
  });
  server.listen(opts.port, opts.host, () => {
    console.log(`AppAtlas dashboard: http://${opts.host}:${opts.port}${config.route}`);
  });
}
```

- [ ] **Step 6: Re-enable serve in index.ts**

Restore the `serve` import and command block in `src/index.ts` if it was commented in Task 9, Step 8.

- [ ] **Step 7: Run all cli tests**

Run: `pnpm --filter appatlas test`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add packages/cli/src/server.ts packages/cli/src/commands/serve.ts packages/cli/src/index.ts packages/cli/test/server.test.ts
git commit -m "feat(cli): serve command with zero-dep http server and source guard"
```

---

## Task 11: Dashboard scaffold + Overview

**Files:**
- Create: `packages/dashboard/package.json`, `packages/dashboard/tsconfig.json`, `packages/dashboard/vite.config.ts`, `packages/dashboard/index.html`, `packages/dashboard/src/types.ts`, `packages/dashboard/src/api.ts`, `packages/dashboard/src/main.tsx`, `packages/dashboard/src/App.tsx`, `packages/dashboard/src/components/Overview.tsx`

- [ ] **Step 1: Create dashboard package.json**

Create `packages/dashboard/package.json`:

```json
{
  "name": "@appatlas/dashboard",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "build": "vite build",
    "dev": "vite"
  },
  "dependencies": {
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "reactflow": "^11.11.0",
    "@dagrejs/dagre": "^1.1.0"
  },
  "devDependencies": {
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "typescript": "^5.6.0",
    "vite": "^5.4.0"
  }
}
```

- [ ] **Step 2: Create dashboard tsconfig**

Create `packages/dashboard/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Create vite config**

Create `packages/dashboard/vite.config.ts`:

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: { outDir: 'dist' },
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } },
});
```

- [ ] **Step 4: Create index.html**

Create `packages/dashboard/index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>AppAtlas</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 5: Create shared types (copied from core schema)**

Create `packages/dashboard/src/types.ts`:

```ts
export type NodeType = 'route' | 'controller' | 'service' | 'table';
export type EdgeType = 'routesTo' | 'dependsOn' | 'calls' | 'queries';

export interface GraphNode {
  id: string; type: NodeType; name: string;
  file?: string; line?: number; meta?: Record<string, unknown>;
}
export interface GraphEdge {
  id: string; source: string; target: string; relation: EdgeType;
}
export interface Graph {
  version: string; generatedAt: string; root: string;
  nodes: GraphNode[]; edges: GraphEdge[];
  stats: Record<NodeType, number>;
}
export interface SourceSnippet { file: string; from: number; snippet: string; }
```

Note: the schema is duplicated here (not imported from core) to keep the dashboard a standalone front-end bundle with no Node build dependency on core. Keep these two files in sync; a later task can extract a shared `@appatlas/schema` package if drift becomes a problem (YAGNI for MVP).

- [ ] **Step 6: Create api client**

Create `packages/dashboard/src/api.ts`:

```ts
import type { Graph, SourceSnippet } from './types.js';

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
```

- [ ] **Step 7: Create Overview component**

Create `packages/dashboard/src/components/Overview.tsx`:

```tsx
import type { Graph } from '../types.js';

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
```

- [ ] **Step 8: Create App + main shells (graph view added in Task 12)**

Create `packages/dashboard/src/App.tsx`:

```tsx
import { useEffect, useState } from 'react';
import type { Graph } from './types.js';
import { fetchGraph } from './api.js';
import { Overview } from './components/Overview.js';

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
      <h1 style={{ padding: '16px 16px 0' }}>AppAtlas</h1>
      <Overview graph={graph} />
    </div>
  );
}
```

Create `packages/dashboard/src/main.tsx`:

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';

createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
);
```

- [ ] **Step 9: Install and verify build**

Run: `pnpm install && pnpm --filter @appatlas/dashboard build`
Expected: Vite build succeeds, emits `packages/dashboard/dist/`.

- [ ] **Step 10: Commit**

```bash
git add packages/dashboard
git commit -m "feat(dashboard): scaffold + Overview page"
```

---

## Task 12: Dashboard Architecture Graph + source panel

**Files:**
- Create: `packages/dashboard/src/layout.ts`, `packages/dashboard/src/components/ArchitectureGraph.tsx`, `packages/dashboard/src/components/SourcePanel.tsx`
- Modify: `packages/dashboard/src/App.tsx`

- [ ] **Step 1: Create dagre layout helper**

Create `packages/dashboard/src/layout.ts`:

```ts
import dagre from '@dagrejs/dagre';
import type { Node, Edge } from 'reactflow';
import type { Graph } from './types.js';

const COLORS: Record<string, string> = {
  route: '#2563eb', controller: '#7c3aed', service: '#059669', table: '#d97706',
};
const W = 180, H = 44;

export function toFlow(graph: Graph): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'LR', nodesep: 40, ranksep: 80 });
  g.setDefaultEdgeLabel(() => ({}));

  for (const n of graph.nodes) g.setNode(n.id, { width: W, height: H });
  for (const e of graph.edges) g.setEdge(e.source, e.target);
  dagre.layout(g);

  const nodes: Node[] = graph.nodes.map((n) => {
    const p = g.node(n.id);
    return {
      id: n.id,
      position: { x: p.x - W / 2, y: p.y - H / 2 },
      data: { label: n.name, raw: n },
      style: {
        width: W, borderRadius: 8, padding: 6, fontSize: 12, color: '#fff',
        background: COLORS[n.type] ?? '#555', border: 'none',
      },
    };
  });
  const edges: Edge[] = graph.edges.map((e) => ({
    id: e.id, source: e.source, target: e.target, label: e.relation, animated: e.relation === 'queries',
  }));
  return { nodes, edges };
}
```

- [ ] **Step 2: Create SourcePanel**

Create `packages/dashboard/src/components/SourcePanel.tsx`:

```tsx
import { useEffect, useState } from 'react';
import type { GraphNode, SourceSnippet } from '../types.js';
import { fetchSource } from '../api.js';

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
```

- [ ] **Step 3: Create ArchitectureGraph**

Create `packages/dashboard/src/components/ArchitectureGraph.tsx`:

```tsx
import { useMemo, useState } from 'react';
import ReactFlow, { Background, Controls, MiniMap, type Node } from 'reactflow';
import 'reactflow/dist/style.css';
import type { Graph, GraphNode } from '../types.js';
import { toFlow } from '../layout.js';
import { SourcePanel } from './SourcePanel.js';

export function ArchitectureGraph({ graph }: { graph: Graph }) {
  const { nodes, edges } = useMemo(() => toFlow(graph), [graph]);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    if (!query) return nodes;
    const q = query.toLowerCase();
    return nodes.map((n) => ({ ...n, hidden: !String(n.data.label).toLowerCase().includes(q) }));
  }, [nodes, query]);

  return (
    <div style={{ position: 'relative', height: 'calc(100vh - 140px)' }}>
      <input
        placeholder="Search nodes…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ position: 'absolute', zIndex: 5, top: 8, left: 8, padding: 6, width: 220 }}
      />
      <ReactFlow
        nodes={filtered}
        edges={edges}
        fitView
        onNodeClick={(_, n: Node) => setSelected(n.data.raw as GraphNode)}
      >
        <Background />
        <Controls />
        <MiniMap />
      </ReactFlow>
      <SourcePanel node={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
```

- [ ] **Step 4: Wire into App**

Replace `packages/dashboard/src/App.tsx`:

```tsx
import { useEffect, useState } from 'react';
import type { Graph } from './types.js';
import { fetchGraph } from './api.js';
import { Overview } from './components/Overview.js';
import { ArchitectureGraph } from './components/ArchitectureGraph.js';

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
```

- [ ] **Step 5: Build to verify**

Run: `pnpm --filter @appatlas/dashboard build`
Expected: Vite build succeeds.

- [ ] **Step 6: Commit**

```bash
git add packages/dashboard
git commit -m "feat(dashboard): architecture graph with dagre layout and source panel"
```

---

## Task 13: Package the dashboard into the CLI + end-to-end verify

**Files:**
- Modify: `packages/cli/package.json` (build script copies dashboard dist)

- [ ] **Step 1: Add dashboard copy to CLI build**

Modify `packages/cli/package.json` scripts so the CLI build pulls in the built dashboard. Replace the `scripts` block:

```json
  "scripts": {
    "build": "tsc -p tsconfig.json && pnpm --filter @appatlas/dashboard build && node -e \"require('node:fs').cpSync('../dashboard/dist','dist/dashboard',{recursive:true})\"",
    "test": "vitest run",
    "dev": "tsx src/index.ts"
  },
```

Note: `runServe` (Task 10) resolves `dashboardDir` as `join(here, '..', 'dashboard')` where `here` is `dist/commands`, so the copied `dist/dashboard` directory is found at runtime.

- [ ] **Step 2: Full build**

Run: `pnpm -r build`
Expected: core, dashboard, cli all build; `packages/cli/dist/dashboard/index.html` exists.

- [ ] **Step 3: End-to-end manual verify**

Run:
```bash
node packages/cli/bin/appatlas.js scan packages/core/test/fixtures/nest-basic
node packages/cli/bin/appatlas.js serve packages/core/test/fixtures/nest-basic --port 3000
```
Open `http://127.0.0.1:3000/_appatlas`.
Expected: Overview shows Routes 2, Controllers 1, Services 2, Tables 2. Graph renders nodes/edges. Clicking a node opens the source panel with a code snippet. Stop server with Ctrl-C.

- [ ] **Step 4: Run full test suite**

Run: `pnpm -r test`
Expected: all core + cli tests PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/cli/package.json
git commit -m "build(cli): bundle dashboard dist into CLI package"
```

---

## Task 14: README + run instructions

**Files:**
- Create: `README.md`

- [ ] **Step 1: Write README**

Create `README.md`:

```markdown
# AppAtlas

Architecture observability for JavaScript/TypeScript backends. Scans your code,
builds a graph of routes/controllers/services/tables, and serves an interactive
local dashboard. No AI, no API keys, 100% local.

> MVP: NestJS + Prisma. Express/Fastify, events/jobs/middleware, and exports are on the roadmap.

## Quick start (from this monorepo)

```bash
pnpm install
pnpm -r build
node packages/cli/bin/appatlas.js scan path/to/your/nest-app
node packages/cli/bin/appatlas.js serve path/to/your/nest-app
# open http://127.0.0.1:3000/_appatlas
```

## Commands

- `appatlas scan [path]` — scan a project, write `.appatlas/graph.json`
- `appatlas serve [path] [--port 3000] [--host 127.0.0.1]` — serve the dashboard

## Config (optional)

`appatlas.config.ts` in the project root:

```ts
export default {
  include: ['src/**/*.ts'],
  exclude: ['**/node_modules/**', '**/dist/**'],
  route: '/_appatlas',
  outDir: '.appatlas',
};
```

## Development

- `pnpm -r test` — run all tests
- Packages: `@appatlas/core` (engine), `@appatlas/dashboard` (UI), `appatlas` (CLI)
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: add README with quick start"
```

---

## Self-Review Notes (author checklist — already applied)

- **Spec coverage:** scan→graph.json (Tasks 8–9), serve+SPA (Tasks 10–13), Nest routes/controllers/services/DI (Tasks 5–6), Prisma tables/queries (Task 7), Overview + Architecture Graph + source viewer (Tasks 11–13), config + defaults (Task 9), error handling: per-file skip is inherent to ts-morph syntactic parse / unknown DI skipped (Task 6) / no-graph message + path guard (Task 10), 127.0.0.1 bind (Task 10), fixture-driven TDD throughout. Non-goals excluded.
- **Type consistency:** `GraphNode`/`GraphEdge`/`Graph` names identical across core and dashboard; `scan(root, options)`, `buildGraph(input)`, `NestAdapter`/`PrismaAdapter` constructors take `root`; `resolveSafeSource(root, rel)`; edge relations `routesTo|dependsOn|calls|queries` consistent.
- **Known ordering dependency:** Task 9 `src/index.ts` imports `serve` (Task 10); flagged inline with a temporary-comment workaround so Task 9's smoke test runs standalone.
```
