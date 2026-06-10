# AppAtlas MVP — Design Spec

Date: 2026-06-10
Status: Approved
Author: Azhar

## Context

AppAtlas is an open-source, fully-local architecture observability and code
intelligence platform for JavaScript/TypeScript backends. It statically scans a
codebase, discovers its structural elements (routes, controllers, services,
models, DB access), builds a graph, and serves an interactive dashboard. No AI,
no API keys, no cloud.

The full PRD spans ~6 independent subsystems and 4 framework phases. This spec
covers **only the first vertical slice (MVP)**: a working end-to-end pipeline for
**NestJS + Prisma** — scan → `graph.json` → live React Flow dashboard. Later
capabilities each get their own spec → plan → implementation cycle.

### Decomposition (build order)

1. **MVP (this spec)** — Monorepo + AST scanner + NestJS (routes/controllers/services/DI)
   + Prisma DB discovery → `graph.json` → CLI `scan`/`serve` → dashboard
   (Overview + Architecture Graph + node→source viewer).
2. Events / Jobs / Middleware / Guards discovery (still Nest).
3. Express + Fastify adapters.
4. Exports (Mermaid/PNG/SVG), explorer pages (Route/Service/DB/Event/Queue), global search.
5. Phase 3/4 frameworks (Hono, Next API) + ORMs (Sequelize, TypeORM, Drizzle).

## Goals (MVP)

- Scan a real NestJS+Prisma repo and produce a correct `graph.json`.
- Serve an interactive, local-only dashboard rendering that graph.
- Click a node → see its source file, line, and a preview snippet.
- Clean, testable package boundaries that demonstrate good architecture.

## Non-Goals (MVP — deferred to later specs)

Events/jobs/middleware/guards/interceptors/pipes; Express/Fastify/Hono/Next;
exports (Mermaid/PNG/SVG); Route/Service/DB/Event/Queue explorer pages; global
search; Sequelize/TypeORM/Drizzle; watch mode; auth/password/IP restriction;
npm publishing.

## Architecture & Data Flow

```
target repo ──▶ ts-morph Project ──▶ Adapters (Nest, Prisma)
                                         │ emit raw nodes + edges
                                         ▼
                                   GraphBuilder (dedup, validate, attach source loc)
                                         ▼
                                    graph.json  (.appatlas/graph.json)
                                         ▼
        appatlas serve ──▶ Node http server ──▶ /api/graph + /api/source + static SPA
                                         ▼
                              React Flow dashboard
```

- **Core** is pure: input (paths) → output (Graph object). No UI, no server, no side effects beyond reading source files.
- **CLI** orchestrates core, writes `graph.json`, runs the server.
- **Dashboard** is a dumb renderer of `graph.json` over HTTP.

## Repository Layout

pnpm monorepo (pnpm 10, Node 22). ES modules, TypeScript, 2-space indent.

```
app-atlas/
  pnpm-workspace.yaml
  package.json                 # workspace root
  packages/
    core/                      # @appatlas/core  — scanner, adapters, graph builder
      src/
      test/fixtures/
    dashboard/                 # @appatlas/dashboard — Vite React SPA (build artifact)
      src/
    cli/                       # appatlas — CLI entry, http server, bundles dashboard dist
      src/
      bin/
  docs/superpowers/specs/
```

- `@appatlas/core` — pure engine. No UI deps. Vitest tests.
- `@appatlas/dashboard` — Vite + React + React Flow SPA. Build output only consumed by CLI.
- `appatlas` — CLI (`bin`). Depends on core; ships built dashboard `dist/`; `npx appatlas` entry.

## `@appatlas/core` Internals

### Scanner
- Load `tsconfig.json` via ts-morph if present; else build an ad-hoc project from `include` globs.
- Apply `exclude` globs (default: `node_modules`, `dist`).
- Returns the set of SourceFiles to analyze.

### Adapter interface
```ts
interface Adapter {
  name: string;
  discover(project: Project): { nodes: Node[]; edges: Edge[] };
}
```
Each adapter is independent and additive — it only contributes nodes/edges. MVP
adapters: `NestAdapter`, `PrismaAdapter`. Adding a framework later = adding an
adapter; nothing else changes.

### NestAdapter
- Class with `@Controller(prefix)` → **controller** node.
- Method decorated `@Get/@Post/@Put/@Patch/@Delete(path)` → **route** node
  (HTTP verb + combined `prefix + path`, normalized) + edge `route ─routesTo→ controller`.
- Class with `@Injectable()` → **service** node.
- Constructor-injection DI: for each constructor parameter, resolve its type to a
  declaration; if that declaration is a known node (service/controller), add edge
  `consumer ─dependsOn→ dependency`. Type resolution via ts-morph type → symbol →
  declaration. Unknown/unresolvable types are skipped.

### PrismaAdapter
- Parse `schema.prisma` (if present) → one **table** node per `model`.
- Detect `prisma.<model>.<method>(...)` call expressions inside services
  (and `PrismaService`/`PrismaClient`-typed handles) → edge `service ─queries→ table`.

### GraphBuilder
- Stable kebab-case ids derived from class/symbol name (+ type prefix to avoid collisions).
- Dedup nodes by id.
- Drop edges whose `source`/`target` is missing from the node set.
- Attach `{ file, line }` source location to every node.
- Compute `stats` (counts per node type).

## Graph Schema (single source of truth — TS types live in core)

```ts
type NodeType = 'route' | 'controller' | 'service' | 'table';
type EdgeType = 'routesTo' | 'dependsOn' | 'calls' | 'queries';

interface Node {
  id: string;
  type: NodeType;
  name: string;
  file?: string;   // relative to scan root
  line?: number;
  meta?: Record<string, unknown>;  // e.g. route { method, path }
}

interface Edge {
  id: string;
  source: string;  // Node.id
  target: string;  // Node.id
  relation: EdgeType;
}

interface Graph {
  version: string;
  generatedAt: string;   // ISO timestamp, stamped by CLI
  root: string;          // absolute scan root
  nodes: Node[];
  edges: Edge[];
  stats: Record<NodeType, number>;
}
```

`calls` is reserved (service→service call edges) and will be populated as DI/call
analysis deepens; MVP primarily emits `routesTo`, `dependsOn`, `queries`.

## `appatlas` CLI (commander)

- `appatlas scan [path]` — run core over `path` (default cwd) → write `.appatlas/graph.json`.
- `appatlas serve [--port 3000] [--host 127.0.0.1]` — load `graph.json`, start a Node
  http server:
  - static SPA mounted at `/_appatlas`
  - `GET /api/graph` → returns `graph.json`
  - `GET /api/source?file=<rel>&line=<n>` → source snippet (±N lines), **path-guarded to scan root**
- `appatlas.config.ts` (optional): `{ include, exclude, route, outDir }`. Sensible
  defaults if absent (`include: ['src']`, `exclude: ['node_modules','dist']`,
  `route: '/_appatlas'`, `outDir: '.appatlas'`).

## `@appatlas/dashboard` (Vite + React + React Flow + TS)

- On load, fetch `/api/graph`. Lay out nodes with dagre auto-layout.
- **Overview** page — counts: routes / controllers / services / tables.
- **Architecture Graph** page — React Flow canvas: zoom, pan, search, node select.
  Selecting a node opens a side panel showing `file:line` + a source preview snippet
  fetched from `/api/source`.
- Node types color-coded by `NodeType`.
- Built with Vite at publish/build time; the CLI bundles and serves the resulting `dist/`.

## Error Handling

- Per-file parse error → skip that file, collect a warning, continue (never crash the whole scan).
- Unknown / unresolvable DI parameter type → skip that edge silently.
- `serve` when no `graph.json` exists → friendly message: "No graph found — run `appatlas scan` first."
- `/api/source` → reject any path that escapes the scan root (path-traversal guard).
- Server binds `127.0.0.1` by default — development-only, per PRD §19.

## Security (MVP)

- Local, dev-only. Bind loopback by default.
- Source endpoint restricted to files under the scan root.
- No auth / password / IP restriction in MVP (deferred).
- No secrets in code; nothing sensitive read or transmitted off-host.

## Testing

- **core** — Vitest. Small fixture NestJS+Prisma apps under `packages/core/test/fixtures/`.
  Each test scans a fixture and asserts exact expected nodes/edges. **TDD: write the
  failing test first, then implement.**
- **cli** — smoke test: `scan` on a fixture writes a structurally valid `graph.json`
  (schema + non-empty nodes/edges).
- **dashboard** — light component tests optional for MVP; focus correctness effort on core.

## Performance (informational)

ts-morph handles medium projects within PRD targets. Not an MVP optimization focus,
but avoid redundant re-parsing (one project load per scan).
