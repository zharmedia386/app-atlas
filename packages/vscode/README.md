# AppAtlas — VS Code Extension

Architecture observability for JS/TS backends, inside VS Code.

The extension orchestrates the `appatlas` CLI — it does not reimplement any analysis logic.
Requires the workspace to be a JS/TS project (NestJS, Express, Fastify, Hono, Next.js, or similar).

## Features

- **Status-bar button** — `$(telescope) AppAtlas` always visible; click to open the dashboard.
- **Simple Browser** — the dashboard opens in VS Code's built-in Simple Browser panel, no external window needed.
- **Output Channel** — all CLI output streams to the "AppAtlas" output channel.

## Commands

Open the Command Palette (`⌘ Shift P` / `Ctrl Shift P`) and search for **AppAtlas**:

| Command | Description |
|---|---|
| `AppAtlas: Open Dashboard` | Start (or reuse) the `appatlas serve` process and open the interactive graph in Simple Browser. |
| `AppAtlas: Scan Workspace` | Run `appatlas scan` on the open workspace and report node/edge counts. |
| `AppAtlas: Check Architecture` | Run `appatlas check` and show a warning if architecture rule violations are found. |
| `AppAtlas: Health Report` | Run `appatlas health` and stream the report to the Output channel. |

## Settings

| Setting | Default | Description |
|---|---|---|
| `appatlas.port` | `3000` | Port used by `appatlas serve` for the dashboard. |

## Running in development (F5)

1. Clone the repo and install dependencies:
   ```bash
   git clone https://github.com/zharmedia386/app-atlas.git
   cd app-atlas
   pnpm install
   pnpm -r build
   ```
2. Open the repo in VS Code.
3. Press **F5** (or use *Run → Start Debugging*) and select **"Run Extension"** from the launch configuration. This opens an **Extension Development Host** window with the extension loaded.
4. In the Extension Development Host, open a JS/TS project folder, then run **AppAtlas: Open Dashboard** from the Command Palette.

## Packaging as .vsix

From `packages/vscode`:

```bash
npx @vscode/vsce package
```

This produces `appatlas-vscode-<version>.vsix` which can be installed with:

```bash
code --install-extension appatlas-vscode-<version>.vsix
```
