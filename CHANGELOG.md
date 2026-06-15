# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/), and the project follows
[Semantic Versioning](https://semver.org/).

## [0.14.0] - 2026-06-15

### Changed
- **System Design** is now a **tech-stack interaction diagram** (frontend / API /
  database / cache / storage / auth / realtime / external + their interactions),
  inferred from `package.json` deps (`graph.dependencies` + `externalHints`) —
  rendered as Mermaid. (Previously duplicated the feature list.)
- **Sequence Diagram** view (formerly "Flows") now renders proper **Mermaid**
  `sequenceDiagram`s.
- **Files** view is now a readable **vertical directory tree** with an
  imports / imported-by panel (replaces the overlapping graph).
- Dashboard layer labels dropped the `L1/L2a/…` codes (plain names).

## [0.13.0] - 2026-06-15

### Added
- **AI insights — layered understanding (L1–L5), MCP-driven.** AppAtlas stays
  AI-free; your agent (Claude/Cursor) generates the layers via MCP prompts/tools
  and they're saved to `.appatlas/insights/` (content-hash cached, gitignored — no
  DB, no keys). Dashboard "Layers" navigation:
  - **L1 System Design** (`build_system_design`), **L2a Feature Areas**
    (`build_feature_areas`), **L2b API & Screens** (static + Next.js page discovery),
    **L3 Flows** (sequences + `build_sequences` gap-fill), **L4 Files**, **L5 Function Flow**.
  - **AI-inferred edges** (`infer_connections`) — connects nodes static analysis
    misses, shown as dashed/confidence-tagged edges distinct from verified ones.
  - MCP tools `get_layer_inputs` / `save_insight`; `/api/insights` endpoint.

## [0.12.0] - 2026-06-12

### Added
- **Architecture presets** — reference-backed rule sets you `extends` instead of
  inventing layer names: `clean` (Clean Architecture, R.C. Martin), `hexagonal`
  (Ports & Adapters, Cockburn), `layered` (N-tier, Fowler), `nestjs`. Use via
  `architecture: { preset: '…' }`, `appatlas check --preset <name>`, or list with
  `appatlas presets`. Preset globs/rules are overridable per project.

## [0.11.0] - 2026-06-12

### Added
- **Method flowcharts** — `functionFlowchart()` renders a function's control flow
  (if/else, loops, switch, return) to Mermaid; `/api/flow` + dashboard Flow section.
- **API testing workbench** — guarded `POST /api/request` proxy (local targets
  only) + a route "API Test" panel (base URL, path, headers, body, response).
- **VS Code extension** (`packages/vscode`) — Open Dashboard / Scan / Check / Health.
- Dashboard UX: per-node subgraph **focus**, **light/dark** theme toggle, and graph
  **layout** options (LR/TB/RL/BT).

## [0.10.0] - 2026-06-12

### Added
- **Route sequence diagrams** — `routeSequence()` + `toMermaidSequence()` in core,
  `/api/trace` + `export?format=sequence` server routes, and a sequence section in
  the dashboard detail panel (ordered call chain + Copy Mermaid) for route nodes.

## [0.9.0] - 2026-06-12

### Added
- **Architecture-compliance rules** — declare `architecture.layers` + `rules`
  (`allow`/`forbid`) in `appatlas.config`; `checkArchitecture` enforces them over
  the file graph. New **`appatlas check`** command (non-zero exit on violations,
  CI-ready), `get_violations` MCP tool, and a dashboard **Compliance** view.
- Files view: readable parent-folder + filename node labels.

## [0.8.0] - 2026-06-12

### Added
- **File-dependency layer** — `graph.files` (import/export graph between local
  files) with **circular-dependency detection** (Tarjan SCC). Surfaced via
  `appatlas files`, the `get_file_graph` MCP tool, and a dashboard **Files** view
  (cycles highlighted).

## [0.7.0] - 2026-06-12

### Added
- **AI architecture context** — `toAgentContext()` renders a deterministic
  Markdown map of the app (overview, subsystems, routes, data, health).
- **`appatlas context`** prints it; **`appatlas rules [--target …]`** writes/updates
  `CLAUDE.md`, `.cursor/rules`, `.github/copilot-instructions.md`, `.windsurf`,
  `AGENTS.md` with an idempotent block.
- **`get_context`** MCP tool + dashboard **"Copy LLM context"** button.

## [0.6.0] - 2026-06-11

### Added
- **Code-health layer** — cyclomatic-complexity hotspots, god-files, orphan
  nodes, and N+1 hints, attached to the graph. Surfaced via `appatlas health`,
  the `get_health` MCP tool, and a dashboard **Health** view.
- **Diff / drift** — `appatlas diff [path] --base <gitref>` scans the working
  tree vs any branch/tag/commit (temporary git worktree) and reports
  added/removed/changed nodes & edges plus **breaking API (route) changes**;
  `--json` supported. Pure `diffGraphs()` exported from core.

## [0.5.0] - 2026-06-11

### Added
- **AI explain via MCP** — the `appatlas mcp` server gained `get_subsystems` and
  `trace_route` tools plus `explain_architecture` / `explain_subsystem` prompts,
  so an agent can narrate the app (AppAtlas itself stays AI-free).
- **Feature-based subsystem clustering** — groups nodes by route feature with
  downstream attachment (e.g. `projects`, `ai`), instead of collapsing real apps
  into one connected blob.

## [0.4.0] - 2026-06-11

### Added
- **Function-framework connectivity** — route handlers (Next.js/Express/Hono) are
  now linked to the DB and to local logic, not just listed:
  - `queries` edges from handlers using Prisma, **TypeORM** repositories, or
    **Drizzle** query builders.
  - `dependsOn` edges from handlers to the local `service` modules they
    import-and-call — following relative imports **and tsconfig `paths` aliases**
    (e.g. `@/lib/...`).
- README dashboard screenshots.

## [0.3.0] - 2026-06-11

### Added
- **`appatlas mcp`** — a stdio MCP server exposing the architecture graph to AI
  agents (Claude/Cursor) with 6 tools: `get_overview`, `list_nodes`,
  `find_nodes`, `get_node`, `get_source`, `export_mermaid`.
- Core query API (`overview`, `listNodes`, `findNodes`, `nodeDetail`).
- `pnpm atlas <command>` script for simpler local CLI usage.
- npm version/downloads badges; this changelog.

## [0.2.1] - 2026-06-11

### Fixed
- Prisma: support multi-file schemas (the `prisma/` folder form, with models in
  `prisma/models/*.prisma`) — previously only `prisma/schema.prisma` was read.

## [0.2.0] - 2026-06-11

### Added
- **Frameworks:** Express, Fastify, Hono route discovery; Next.js App Router
  (`route.ts` per-method) and Pages Router (`pages/api`) routes.
- **ORMs:** TypeORM (`@Entity` + repository queries), Sequelize (`@Table`),
  Drizzle (`pgTable`/`mysqlTable`/`sqliteTable`).
- **NestJS lifecycle:** guards / interceptors / pipes / middleware, with `uses`
  edges from `@UseGuards`/`@UseInterceptors`/`@UsePipes`.
- **Events & jobs:** `emit`/`@OnEvent` (events), `@Processor`/`@InjectQueue`
  (BullMQ queues & workers).
- **Exports:** Mermaid + JSON (`appatlas export`), PNG/SVG and Copy-Mermaid from
  the dashboard.
- **Dashboard:** explorer sidebar (per-category lists), ⌘K command palette,
  source preview panel.
- **`appatlas watch`:** re-scan on file change with live dashboard reload (SSE).
- CI (build + test) and tag-triggered npm release workflows.

### Changed
- Dashboard redesign ("Observatory" dark theme, React Flow, smoothstep edges).
- Dashboard bundle split into cacheable chunks; `html-to-image` loaded on demand.

## [0.1.0] - 2026-06-10

### Added
- Initial MVP: NestJS + Prisma scanner (routes, controllers, services, DI,
  tables, queries) → `graph.json` → local React Flow dashboard.
- CLI `scan` / `serve`; zero-dependency dashboard server with a path-guarded
  source-preview endpoint.
