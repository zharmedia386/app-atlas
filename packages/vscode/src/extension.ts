import * as vscode from 'vscode';
import { spawn, ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import * as path from 'node:path';

// ---------------------------------------------------------------------------
// Module-level state — single serve child per extension lifetime
// ---------------------------------------------------------------------------

let serveChild: ChildProcess | undefined;
let serveDashboardUrl: string | undefined;
let outputChannel: vscode.OutputChannel;

// ---------------------------------------------------------------------------
// CLI resolution
// ---------------------------------------------------------------------------

/**
 * Resolve the appatlas CLI entry point.
 *
 * `appatlas` is an ESM package with `"type":"module"`, so its bin shim
 * (`bin/appatlas.js`) is a bare `import '../dist/index.js'` and must be
 * executed by Node rather than require()'d. We just need its file-system
 * path; using createRequire on *this* file's location makes that work from
 * the CJS extension host.
 */
function resolveCliEntry(): string {
  // __dirname is available because this extension compiles to CJS
  const req = createRequire(__filename);
  // Resolve the package root, then navigate to the bin file
  const pkgJsonPath = req.resolve('appatlas/package.json');
  const pkgRoot = path.dirname(pkgJsonPath);
  return path.join(pkgRoot, 'bin', 'appatlas.js');
}

// Resolve once at module load; throws early if the package isn't linked
let CLI_PATH: string;
try {
  CLI_PATH = resolveCliEntry();
} catch {
  // Defer the error — we'll surface it when a command is first invoked
  CLI_PATH = '';
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Return the first workspace folder path, or show a warning and return undefined. */
function workspaceRoot(): string | undefined {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!root) {
    void vscode.window.showWarningMessage('AppAtlas: No workspace folder is open.');
    return undefined;
  }
  return root;
}

interface RunOptions {
  /** Called for each line written to stdout */
  onLine?: (line: string) => void;
}

/**
 * Spawn the appatlas CLI with `args` rooted at `cwd`.
 * All stdout + stderr lines are echoed to the output channel.
 * Resolves with the process exit code.
 */
function runCli(args: string[], cwd: string, opts: RunOptions = {}): Promise<number> {
  return new Promise((resolve) => {
    if (!CLI_PATH) {
      outputChannel.appendLine('[AppAtlas] ERROR: could not resolve appatlas CLI. Run `pnpm install`.');
      resolve(1);
      return;
    }

    outputChannel.appendLine(`\n> appatlas ${args.join(' ')}`);

    const child = spawn(process.execPath, [CLI_PATH, ...args], {
      cwd,
      env: process.env,
    });

    let stdoutBuf = '';

    child.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      stdoutBuf += text;
      // Flush complete lines
      const lines = stdoutBuf.split('\n');
      stdoutBuf = lines.pop() ?? '';
      for (const line of lines) {
        outputChannel.appendLine(line);
        opts.onLine?.(line);
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      outputChannel.append(chunk.toString());
    });

    child.on('close', (code) => {
      // Flush any remaining partial line
      if (stdoutBuf) {
        outputChannel.appendLine(stdoutBuf);
        opts.onLine?.(stdoutBuf);
      }
      resolve(code ?? 0);
    });

    child.on('error', (err) => {
      outputChannel.appendLine(`[AppAtlas] spawn error: ${err.message}`);
      resolve(1);
    });
  });
}

// ---------------------------------------------------------------------------
// Command implementations
// ---------------------------------------------------------------------------

/** appatlas.scan — scan workspace and report node/edge counts */
async function cmdScan(): Promise<void> {
  const root = workspaceRoot();
  if (!root) return;

  outputChannel.show(true);

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: 'AppAtlas: scanning workspace…',
      cancellable: false,
    },
    async () => {
      let summaryLine = '';

      const code = await runCli(['scan', root], root, {
        onLine(line) {
          // e.g. "  42 nodes, 87 edges -> /path/.appatlas/graph.json"
          if (line.includes('nodes,') && line.includes('edges')) {
            summaryLine = line.trim();
          }
        },
      });

      if (code === 0) {
        // Try to extract "N nodes, M edges" for a friendly message
        const match = summaryLine.match(/(\d+)\s+nodes,\s+(\d+)\s+edges/);
        const detail = match
          ? `${match[1]} nodes, ${match[2]} edges`
          : 'graph written';
        void vscode.window.showInformationMessage(`AppAtlas scan complete — ${detail}`);
      } else {
        void vscode.window.showErrorMessage('AppAtlas: scan failed — see Output for details.');
      }
    },
  );
}

/**
 * appatlas.openDashboard — start (or reuse) a `serve` child process and open
 * the dashboard URL in VS Code's built-in Simple Browser.
 */
async function cmdOpenDashboard(context: vscode.ExtensionContext): Promise<void> {
  const root = workspaceRoot();
  if (!root) return;

  // If the server is already running, just reopen the URL
  if (serveChild && serveDashboardUrl) {
    outputChannel.appendLine('[AppAtlas] Reusing running dashboard server.');
    await vscode.commands.executeCommand('simpleBrowser.show', serveDashboardUrl);
    return;
  }

  outputChannel.show(true);

  const port = vscode.workspace.getConfiguration('appatlas').get<number>('port', 3000);

  if (!CLI_PATH) {
    void vscode.window.showErrorMessage('AppAtlas: CLI not found. Run `pnpm install` in the repo.');
    return;
  }

  outputChannel.appendLine(`\n> appatlas serve ${root} --port ${port}`);

  const child = spawn(process.execPath, [CLI_PATH, 'serve', root, '--port', String(port)], {
    cwd: root,
    env: process.env,
  });

  serveChild = child;
  serveDashboardUrl = undefined;

  // Kill the child when the extension deactivates
  const disposeKill = { dispose: () => killServe() };
  context.subscriptions.push(disposeKill);

  let resolved = false;

  await new Promise<void>((resolve, reject) => {
    let stdoutBuf = '';

    child.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      stdoutBuf += text;
      const lines = stdoutBuf.split('\n');
      stdoutBuf = lines.pop() ?? '';

      for (const line of lines) {
        outputChannel.appendLine(line);

        // Detect the "AppAtlas dashboard: http://..." ready line
        const urlMatch = line.match(/AppAtlas dashboard:\s+(http:\/\/\S+)/);
        if (urlMatch && !resolved) {
          resolved = true;
          serveDashboardUrl = urlMatch[1];
          resolve();
        }
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      outputChannel.append(chunk.toString());
    });

    child.on('close', (code) => {
      if (stdoutBuf) outputChannel.appendLine(stdoutBuf);
      serveChild = undefined;
      serveDashboardUrl = undefined;
      if (!resolved) {
        reject(new Error(`appatlas serve exited with code ${code ?? 'null'} before printing the URL`));
      }
    });

    child.on('error', (err) => {
      serveChild = undefined;
      serveDashboardUrl = undefined;
      reject(err);
    });
  }).then(async () => {
    if (serveDashboardUrl) {
      await vscode.commands.executeCommand('simpleBrowser.show', serveDashboardUrl);
    }
  }).catch((err: Error) => {
    void vscode.window.showErrorMessage(`AppAtlas: dashboard failed to start — ${err.message}`);
  });
}

/** appatlas.check — run architecture rule check and surface violations */
async function cmdCheck(): Promise<void> {
  const root = workspaceRoot();
  if (!root) return;

  outputChannel.show(true);

  const stdoutLines: string[] = [];

  const code = await runCli(['check', root], root, {
    onLine(line) {
      stdoutLines.push(line);
    },
  });

  if (code === 0) {
    void vscode.window.showInformationMessage('AppAtlas: architecture rules pass ✓');
  } else {
    // Parse the "N violation(s)" summary line
    const summaryLine = stdoutLines.find((l) => /\d+\s+violation/.test(l));
    const countMatch = summaryLine?.match(/(\d+)\s+violation/);
    const count = countMatch ? countMatch[1] : '?';
    void vscode.window.showWarningMessage(
      `AppAtlas: ${count} architecture violation(s) — see Output`,
    );
  }
}

/** appatlas.health — run health report and reveal output */
async function cmdHealth(): Promise<void> {
  const root = workspaceRoot();
  if (!root) return;

  outputChannel.show(true);
  await runCli(['health', root], root);
}

// ---------------------------------------------------------------------------
// Kill helper
// ---------------------------------------------------------------------------

function killServe(): void {
  if (serveChild) {
    serveChild.kill();
    serveChild = undefined;
    serveDashboardUrl = undefined;
  }
}

// ---------------------------------------------------------------------------
// Extension lifecycle
// ---------------------------------------------------------------------------

export function activate(context: vscode.ExtensionContext): void {
  // Output channel — shared by all commands
  outputChannel = vscode.window.createOutputChannel('AppAtlas');
  context.subscriptions.push(outputChannel);

  // Status-bar item — always visible, opens dashboard on click
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
  statusBar.text = '$(telescope) AppAtlas';
  statusBar.command = 'appatlas.openDashboard';
  statusBar.tooltip = 'Open AppAtlas Dashboard';
  statusBar.show();
  context.subscriptions.push(statusBar);

  // Register commands
  context.subscriptions.push(
    vscode.commands.registerCommand('appatlas.scan', cmdScan),

    vscode.commands.registerCommand('appatlas.openDashboard', () =>
      cmdOpenDashboard(context),
    ),

    vscode.commands.registerCommand('appatlas.check', cmdCheck),

    vscode.commands.registerCommand('appatlas.health', cmdHealth),
  );
}

export function deactivate(): void {
  killServe();
}
