# Contributing to AppAtlas

Thanks for your interest — **AppAtlas is open to everyone.** Bug reports, docs,
new framework/ORM adapters, dashboard polish, and ideas are all welcome.

## Ways to help

- ⭐ **Star** the repo and share it.
- 🐛 **Open an issue** for bugs or feature requests.
- 🧩 **Add an adapter** for a framework or ORM we don't cover yet (great first PR — see below).
- 📖 **Improve docs** or the landing page.
- 🧪 **Add tests** or fixtures for edge cases you hit.

## Project layout

```
packages/core       @appatlas/core   — scanner engine (ts-morph adapters → graph)
packages/cli        appatlas         — CLI + dashboard server + MCP
packages/dashboard  @appatlas/dashboard — React Flow dashboard (bundled into the CLI)
packages/vscode     appatlas-vscode  — VS Code extension
site                marketing landing (private, not published)
```

## Dev setup

```bash
git clone https://github.com/zharmedia386/app-atlas
cd app-atlas
pnpm install
pnpm -r build
pnpm -r test          # all tests must pass
```

Try it against a sample: `pnpm atlas scan sample/nest-prisma && pnpm atlas serve sample/nest-prisma`.

## Adding a framework / ORM adapter

Adapters are small and self-contained — the best place to start:

1. Create `packages/core/src/adapters/<name>.ts` implementing the `Adapter` interface
   (`{ name, discover(project): { nodes, edges } }`). Mirror an existing one
   (`prisma.ts`, `express.ts`, `nest.ts`).
2. Add a fixture under `packages/core/test/fixtures/<name>/` and a TDD test
   (`<name>.test.ts`) — write the failing test first.
3. Register your adapter in `packages/core/src/scan.ts`.
4. `pnpm --filter @appatlas/core test` green + `pnpm -r build` clean.

## Pull requests

- Branch from `main`; keep PRs focused.
- Follow the existing style (ESM, 2-space, descriptive names). Write a test for new behaviour.
- Run `pnpm -r build && pnpm -r test` before pushing.
- Conventional-commit style messages are appreciated (`feat(core): …`, `fix(cli): …`).

## Code of conduct

Be kind and constructive. Assume good intent. We want this to be a welcoming
project for first-time contributors.

By contributing you agree your work is licensed under the project's [MIT License](./LICENSE).
