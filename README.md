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
