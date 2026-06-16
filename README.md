<img src="./docs/images/logo.svg" width="72" align="left" alt="AppAtlas logo" />

# AppAtlas

[![CI](https://github.com/zharmedia386/app-atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/zharmedia386/app-atlas/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/appatlas.svg)](https://www.npmjs.com/package/appatlas)
[![npm downloads](https://img.shields.io/npm/dm/appatlas.svg)](https://www.npmjs.com/package/appatlas)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-2dd4bf.svg)](./CONTRIBUTING.md)

**🌐 Site: [appatlas.vercel.app](https://appatlas.vercel.app)** · **📦 npm: [`appatlas`](https://www.npmjs.com/package/appatlas)**

Architecture observability for JavaScript/TypeScript backends. Scans your code,
builds a graph of how it actually works, and serves an interactive local
dashboard. **No AI baked in. No API keys. 100% local.** The scanner is pure
static analysis — it ships no model and makes no inference. Optionally connect
your own coding agent (Claude, Cursor) over MCP for AI narration: your editor,
your keys.

> Swagger answers *"what APIs exist?"* — AppAtlas answers *"how does this app actually work?"*

<video src="https://appatlas.vercel.app/demo.mp4" poster="https://appatlas.vercel.app/demo-poster.jpg" controls muted loop playsinline width="100%"></video>

> ▶️ **[Watch the 60-second tour](https://appatlas.vercel.app)** — scan → graph → System Design → sequences → files → function flow → ⌘K → MCP.

![AppAtlas dashboard](./docs/images/dashboard.png)

## What it discovers

| Category | Detected from |
| --- | --- |
| **Routes** | NestJS `@Get/@Post/…`, Express/Fastify/Hono route calls, Next.js App + Pages API routes |
| **Controllers / Services** | `@Controller` / `@Injectable` |
| **Dependencies** | constructor injection (`dependsOn`) |
| **Tables / Queries** | Prisma schema + calls, TypeORM `@Entity` + repositories, Sequelize `@Table`, Drizzle `pgTable` |
| **Events** | `emitter.emit('x')` + `@OnEvent('x')` handlers (`emits` / `listensTo`) |
| **Jobs / Queues** | `@Processor('q')` workers + `@InjectQueue('q')` producers (`processes` / `enqueues`) |
| **Request lifecycle** | guards / interceptors / pipes / middleware + `@UseGuards`/`@UseInterceptors`/`@UsePipes` (`uses`) |

**Frameworks:** NestJS, Express, Fastify, Hono, Next.js API routes.
**ORMs:** Prisma, TypeORM, Sequelize, Drizzle.

## Install

```bash
npm i -g appatlas      # or: npx appatlas <command>
```

## Quick start

```bash
npx appatlas scan  path/to/your/app
npx appatlas serve path/to/your/app
# open http://127.0.0.1:3000/_appatlas
```

From a clone of this repo, use the `atlas` script (forwards any subcommand/flag):

```bash
pnpm install && pnpm build
pnpm atlas scan  path/to/your/app
pnpm atlas serve path/to/your/app --port 3000
pnpm atlas watch path/to/your/app          # live re-scan + reload
pnpm atlas mcp   path/to/your/app          # MCP server for AI agents
```

## Commands

- `appatlas scan [path]` — scan a project, write `.appatlas/graph.json`
- `appatlas serve [path] [--port 3000] [--host 127.0.0.1]` — serve the dashboard (loopback only)
- `appatlas watch [path] [--port 3000]` — scan + serve, then re-scan on file change and live-reload the dashboard
- `appatlas export <mermaid|json> [path] [--out file]` — export the graph
- `appatlas files [path]` — print the file import graph: file/edge counts, circular dependencies, and the top 5 most-imported files
- `appatlas check [path]` — check architecture rules; prints violations and exits 1 if any are found (CI-friendly)
- `appatlas health [path]` — code-health report: complexity hotspots, god files, orphan nodes, N+1 hints
- `appatlas diff [path] --base <gitref>` — diff the working tree vs a branch/tag/commit (git worktree); reports added/removed/changed nodes & edges + breaking route changes (`--json` supported)
- `appatlas context [path]` / `appatlas rules [path] [--target …]` — generate deterministic Markdown architecture context / write it into AI rules files (see **AI rules**)
- `appatlas mcp [path]` — run an MCP server exposing the graph to AI agents (see **MCP**)

## Config (optional)

`appatlas.config.js` (or `.mjs`) in the project root:

```js
export default {
  include: ['src/**/*.ts'],
  exclude: ['**/node_modules/**', '**/dist/**'],
  route: '/_appatlas',
  outDir: '.appatlas',
};
```

## Architecture rules

Add an `architecture` block to your config to enforce layer dependency rules. Run `appatlas check` in CI to fail the build on violations.

```js
// appatlas.config.mjs
export default {
  include: ['src/**/*.ts'],
  architecture: {
    // Assign files to named layers via glob patterns (first match wins)
    layers: {
      controllers: ['**/*.controller.ts'],
      services:    ['**/*.service.ts'],
      repositories: ['**/*.repository.ts'],
    },
    rules: [
      // services may import repositories but must NOT import controllers
      { from: 'services',    forbid: ['controllers'], message: 'services must not import controllers' },
      // controllers may only import services and other controllers
      { from: 'controllers', allow:  ['controllers', 'services'] },
    ],
  },
};
```

Each rule targets files in the `from` layer and evaluates every outgoing import edge:

- **`forbid`** — violation when the target file belongs to any of the listed layers.
- **`allow`** — violation when the target file belongs to a *different* layer that is **not** in the allow list (same-layer imports are always allowed).

Run the check:

```bash
appatlas check          # exits 0 (no violations) or 1 (violations found)
```

Example output when violations are found:

```
✗ src/users/users.service.ts → src/users/users.controller.ts  [services → controllers] services must not import controllers

1 violation(s)
```

Violations are also available via the MCP `get_violations` tool and stored in `.appatlas/graph.json` as `graph.violations` after an `appatlas scan`.

### Presets

AppAtlas ships four reference-backed presets so you can `extends` a well-known pattern without inventing layer names from scratch.

| Preset | Source | Layers |
|---|---|---|
| `clean` | Clean Architecture — Robert C. Martin (2017) | `entities`, `usecases`, `adapters`, `frameworks` |
| `hexagonal` | Ports & Adapters — Alistair Cockburn (2005) | `domain`, `ports`, `adapters` |
| `layered` | N-tier / Layered — Fowler, PoEAA (2002) | `presentation`, `application`, `data`, `domain` |
| `nestjs` | NestJS conventions — NestJS official docs | `controllers`, `services`, `repositories` |

**Use a preset in your config:**

```js
// appatlas.config.mjs
export default {
  include: ['src/**/*.ts'],
  architecture: {
    preset: 'clean',
    // Optionally override a layer's globs or append extra rules:
    layers: {
      // Replace the preset's "entities" glob with your own path
      entities: ['src/domain/entities/**'],
    },
    rules: [
      // Add project-specific rules on top of the preset's rules
      { from: 'adapters', forbid: ['usecases'], message: 'adapters must go through ports' },
    ],
  },
};
```

**Use a preset directly from the CLI (no config file needed):**

```bash
appatlas check . --preset nestjs   # exits 0 or 1 like a normal check
appatlas check . --preset layered
appatlas check . --preset clean
appatlas check . --preset hexagonal
```

**List all available presets:**

```bash
appatlas presets
```

Output:

```
Available architecture presets:

  clean        Clean Architecture — Robert C. Martin (2017): dependency rule, layers point inward
  hexagonal    Hexagonal / Ports & Adapters — Alistair Cockburn (2005): domain isolated from adapters
  layered      Layered / N-tier — Fowler, PoEAA (2002): strict downward-only layer dependencies
  nestjs       NestJS conventions — NestJS docs: controllers → services → repositories, no skipping

Usage in config:  architecture: { preset: 'clean' }
Usage in CLI:     appatlas check . --preset layered
```

Presets ship sensible default globs which you can override per project — user-supplied `layers` keys override preset keys by name, and user-supplied `rules` are appended after the preset's rules.

## VS Code extension

`packages/vscode` — a VS Code extension that wraps the `appatlas` CLI and exposes four commands directly in the editor:

| Command | What it does |
|---|---|
| `AppAtlas: Open Dashboard` | Launches `appatlas serve` and opens the graph in VS Code's built-in Simple Browser |
| `AppAtlas: Scan Workspace` | Runs `appatlas scan` and reports node/edge counts |
| `AppAtlas: Check Architecture` | Runs `appatlas check` and surfaces violations in a warning notification |
| `AppAtlas: Health Report` | Runs `appatlas health` and streams output to the Output channel |

See [`packages/vscode/README.md`](./packages/vscode/README.md) for dev setup and packaging instructions.

## Packages

- `@appatlas/core` — static-analysis engine (ts-morph adapters → graph)
- `appatlas` — CLI + zero-dependency dashboard server
- `@appatlas/dashboard` — React Flow SPA (bundled into the CLI, not published)
- `appatlas-vscode` — VS Code extension (distributed as .vsix, not npm-published)

## Development

```bash
pnpm -r test     # run all tests
pnpm -r build    # build every package
```

## Releasing

CI runs build + tests on every push/PR. To publish to npm, add an `NPM_TOKEN`
repo secret and push a `v*` tag — `.github/workflows/release.yml` publishes
`@appatlas/core` and `appatlas`.

## Dashboard

- Interactive **React Flow** graph — dagre layout (LR/TB/RL/BT), smoothstep edges, search, minimap, **subgraph focus**, **light/dark** theme
- **Explorer sidebar** — per-category lists + dedicated **Health**, **Files** (import graph + cycles), and **Compliance** (rule violations) views
- **⌘K command palette** — jump to any node
- Click a node → **source preview**, plus for routes a **sequence diagram** (call chain), a **method flowchart** (control flow, Mermaid), and an **API test** panel (fire the request, see the response)
- **Layers** sidebar — **System Design** (tech-stack interaction diagram), **Features**, **API & Screens**, **Sequence Diagram**, **Files** (vertical directory tree + imports), **Function Flow** — AI-synthesized via MCP (see below)
- **Export** — Mermaid / JSON (CLI `appatlas export`), PNG / SVG, and Copy-LLM-context (dashboard)

| ⌘K command palette | Node detail + sequence + API test |
|---|---|
| ![Command palette](./docs/images/command-palette.png) | ![Detail panel](./docs/images/detail-panel.png) |

### Layered insights

The **Layers** views render AI-synthesized understanding on top of the static graph (generated by your own agent over MCP — AppAtlas adds no LLM). Codes like `L1/L2a` are kept out of the UI.

| System Design — tech-stack interactions | Sequence Diagram (Mermaid) |
|---|---|
| ![System Design](./docs/images/system-design.png) | ![Sequence diagram](./docs/images/sequence.png) |

| Files — directory tree + imports | Graph with AI-inferred edges |
|---|---|
| ![Files tree](./docs/images/files.png) | ![AI-inferred edges](./docs/images/ai-edges.png) |

## MCP (AI agents)

`appatlas mcp [path]` starts a **stdio MCP server** that exposes the scanned architecture graph to AI agents such as Claude (Cursor, Claude Desktop, Claude Code).

The server scans the project fresh on startup (no prior `appatlas scan` required) and makes the entire graph queryable via 14 tools:

| Tool | Description |
|---|---|
| `get_overview` | High-level summary: node/edge counts by type |
| `list_nodes` | All nodes, optionally filtered by node type |
| `find_nodes` | Nodes whose name contains a search string |
| `get_node` | Full detail for one node: incoming + outgoing edges |
| `get_source` | ±6 lines of source code around a file+line |
| `export_mermaid` | Full graph as a Mermaid `flowchart LR` string |
| `get_subsystems` | Structured subsystems (connected components): name, nodeIds, counts, edgeCount |
| `trace_route` | BFS from a route node — returns every step (from/relation/to) and reachable nodes |
| `get_health` | Full code-health report: cyclomatic complexity hotspots, god files, orphan nodes, N+1 hints |
| `get_context` | Deterministic Markdown architecture context — overview, subsystems, routes, data, health. Paste directly into AI system prompts. |
| `get_file_graph` | File-level import/export graph: all source file nodes (path, LOC, import/export counts), directed import edges, and circular-dependency cycles |
| `get_violations` | All architecture rule violations (layer dependency breaches) detected by the rules configured in `appatlas.config`. Returns `[]` if no rules are configured or no violations found. |
| `get_layer_inputs` | `layer` (InsightLayer) | Returns the structured data slice an AI agent needs to synthesize an insight for the given layer. For `l1-system`: overview stats, subsystem list, route method+path, table names, and edge relation counts. |
| `save_insight` | `layer` (InsightLayer), `data` (object) | Persists a synthesized insight to `.appatlas/insights/<layer>.json` tagged with the current graph hash. The REST endpoint `/api/insights` marks it `stale: true` when the graph changes. |

### Prompts

AppAtlas also registers **MCP prompts** that guide an AI agent (Claude, Cursor) to narrate or document your architecture. AppAtlas itself adds no LLM — it serves the graph structure and a guiding prompt; the agent does the narration.

| Prompt | Args | What it does |
|---|---|---|
| `explain_architecture` | _(none)_ | Instructs the agent to call `get_overview` + `get_subsystems`, then narrate the full architecture grouped by subsystem, citing `file:line` for every claim |
| `explain_subsystem` | `subsystem` (string) | Instructs the agent to `trace_route` on every route in the named subsystem and explain its responsibility, request flow, and files |
| `build_system_design` | _(none)_ | Instructs the agent to call `get_layer_inputs` with `l1-system`, synthesize a **tech-stack interaction model** (`{ summary, components, interactions }` — frontend / API / database / cache / storage / auth / realtime / external + how they talk to each other), then call `save_insight` to cache it in `.appatlas/insights/l1-system.json` |
| `build_feature_areas` | _(none)_ | Instructs the agent to call `get_layer_inputs` with `l2a-features`, synthesize feature-area JSON (name, description, subsystems, routes, services, tables, relatedFeatures), then call `save_insight` to cache it in `.appatlas/insights/l2a-features.json` |
| `infer_connections` | _(none)_ | Instructs the agent to call `get_layer_inputs` with `connections`, identify node pairs that are clearly related but have no edge (especially orphans and weakly-connected nodes), propose AI-inferred edges with confidence scores and rationale, then call `save_insight` to cache them in `.appatlas/insights/connections.json` |
| `build_sequences` | _(none)_ | Instructs the agent to call `get_layer_inputs` with `l3-sequence`, enrich statically thin or missing traces (orphan routes) with conservatively inferred steps (marked `inferred: true`), then call `save_insight` to cache the sequences in `.appatlas/insights/l3-sequence.json` |

### Insights storage (`.appatlas/insights/`)

The `save_insight` tool persists AI-synthesized layered views next to `graph.json`:

```
.appatlas/
  graph.json          ← static architecture graph
  insights/
    l1-system.json    ← System Design (tech-stack components + interactions)
```

Each insight is tagged with a `graphHash` (stable FNV-1a hash of node ids + edge keys). The `/api/insights` REST endpoint returns all stored insights annotated with `stale: false|true` — an insight is stale when the current graph hash differs from the one at generation time. Stale insights are kept on disk and never auto-deleted; the agent re-runs the relevant prompt to refresh them.

**Example** — In Claude Desktop or Claude Code (with AppAtlas MCP configured), run the `explain_subsystem` prompt with `subsystem=projects`. The agent will call `get_subsystems`, find the `projects` cluster, trace each route, and narrate the full request flow from route to service to table, citing file:line.

### Client config example

Add this to your Claude / Cursor MCP config (e.g. `claude_desktop_config.json` or `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "appatlas": {
      "command": "npx",
      "args": ["appatlas", "mcp", "/abs/path/to/project"]
    }
  }
}
```

After connecting, the AI can ask questions like *"which services query the User table?"* or *"show me the source for UsersController"* directly against your live codebase graph.

## AI rules

AppAtlas can generate a **deterministic Markdown architecture context** from the graph and inject it into your AI assistant's rules files — so every conversation already knows your project's routes, services, tables, and health hotspots.

### `appatlas context [path]`

Prints the Markdown context to stdout. Pipe it anywhere:

```bash
appatlas context .
appatlas context . > context.md
appatlas context . | pbcopy   # copy to clipboard (macOS)
```

### `appatlas rules [path] [--target <target>]`

Writes (or updates) the context into standard AI rules files inside the scanned project. If a file already contains an `<!-- BEGIN APPATLAS -->…<!-- END APPATLAS -->` block it is replaced in-place; otherwise the block is appended.

| `--target` | File written |
|---|---|
| `claude` | `CLAUDE.md` |
| `cursor` | `.cursor/rules/appatlas.mdc` |
| `copilot` | `.github/copilot-instructions.md` |
| `windsurf` | `.windsurf/rules/appatlas.md` |
| `agents` | `AGENTS.md` |
| `all` _(default)_ | All of the above |

```bash
appatlas rules .                   # write all targets
appatlas rules . --target claude   # CLAUDE.md only
appatlas rules . --target cursor   # .cursor/rules/appatlas.mdc only
```

Re-run after any structural change to keep rules files in sync. The context is deterministic (no timestamps, stable sort) so the diff is clean and committable.

## Roadmap

- ✅ NestJS · Express · Fastify · Hono · Next.js (App + Pages API) route discovery
- ✅ Prisma · TypeORM · Sequelize · Drizzle (tables + queries, incl. function handlers)
- ✅ Dependencies (DI + function→module), events, jobs/queues, request lifecycle
- ✅ Code health (complexity / god-files / orphans / N+1) + file-dependency graph & cycles
- ✅ Architecture-compliance rules (`appatlas check`, CI exit code)
- ✅ Diff / drift vs any git ref + breaking-route detection
- ✅ Sequence diagrams + method control-flow flowcharts (Mermaid)
- ✅ Exports (Mermaid / JSON / PNG / SVG), explorer views, ⌘K palette, watch + live reload
- ✅ MCP server + explain prompts — AI agent integration (Claude/Cursor) + AI-rules generation
- ✅ Layered insights (System Design / Features / API & Screens / Sequence / Files / Function Flow) + AI-inferred edges — MCP-driven, `.appatlas/insights/` hash-cached
- ✅ VS Code extension · API testing workbench · light/dark themes
- ⏳ Runtime tracing / OpenTelemetry (live request visualization)
- ⏳ Multi-language (Python / Go / Java / PHP / .NET)

## Landing page

The marketing site lives in `site/` (private, not published to npm). Run `pnpm --filter appatlas-site dev` to start the dev server; `pnpm --filter appatlas-site build` produces `site/dist/` for static hosting (Vercel / GitHub Pages).

## Contributing

AppAtlas is **open to everyone** — bug reports, docs, dashboard polish, and
especially new framework/ORM **adapters** are welcome. Adapters are small and
self-contained, making them a great first PR (mirror
`packages/core/src/adapters/prisma.ts`). See **[CONTRIBUTING.md](./CONTRIBUTING.md)**.

## License

MIT © M Azhar Alauddin
