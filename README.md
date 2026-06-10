# AppAtlas

[![CI](https://github.com/zharmedia386/app-atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/zharmedia386/app-atlas/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

Architecture observability for JavaScript/TypeScript backends. Scans your code,
builds a graph of how it actually works, and serves an interactive local
dashboard. **No AI, no API keys, 100% local.**

> Swagger answers *"what APIs exist?"* — AppAtlas answers *"how does this app actually work?"*

## What it discovers

NestJS + Prisma today:

| Category | Detected from |
| --- | --- |
| **Routes** | `@Get/@Post/@Put/@Patch/@Delete` on controllers |
| **Controllers / Services** | `@Controller` / `@Injectable` |
| **Dependencies** | constructor injection (`dependsOn`) |
| **Tables / Queries** | `prisma/schema.prisma` models + `prisma.<model>.<method>()` calls |
| **Events** | `emitter.emit('x')` + `@OnEvent('x')` handlers (`emits` / `listensTo`) |
| **Jobs / Queues** | `@Processor('q')` workers + `@InjectQueue('q')` producers (`processes` / `enqueues`) |

## Quick start

```bash
pnpm install
pnpm -r build
node packages/cli/bin/appatlas.js scan path/to/your/nest-app
node packages/cli/bin/appatlas.js serve path/to/your/nest-app
# open http://127.0.0.1:3000/_appatlas
```

Once published: `npx appatlas scan . && npx appatlas serve .`

## Commands

- `appatlas scan [path]` — scan a project, write `.appatlas/graph.json`
- `appatlas serve [path] [--port 3000] [--host 127.0.0.1]` — serve the dashboard (loopback only)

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

## Packages

- `@appatlas/core` — static-analysis engine (ts-morph adapters → graph)
- `appatlas` — CLI + zero-dependency dashboard server
- `@appatlas/dashboard` — React Flow SPA (bundled into the CLI, not published)

## Development

```bash
pnpm -r test     # run all tests
pnpm -r build    # build every package
```

## Releasing

CI runs build + tests on every push/PR. To publish to npm, add an `NPM_TOKEN`
repo secret and push a `v*` tag — `.github/workflows/release.yml` publishes
`@appatlas/core` and `appatlas`.

## Roadmap

- ✅ NestJS + Prisma · routes/controllers/services/DI/tables/queries
- ✅ Events + jobs/queues discovery
- ⏳ Middleware / guards / interceptors / pipes
- ⏳ Express + Fastify adapters
- ⏳ Exports (Mermaid / PNG / SVG), explorer pages, global search
- ⏳ Other ORMs (Sequelize / TypeORM / Drizzle), Hono, Next API routes

## License

MIT © M Azhar Alauddin
