import { Command } from 'commander';
import { runScan } from './commands/scan.js';
import { runServe } from './commands/serve.js';
import { runWatch } from './commands/watch.js';
import { runExport } from './commands/export.js';
import { runMcp } from './commands/mcp.js';
import { runHealth } from './commands/health.js';
import { runFiles } from './commands/files.js';
import { runDiff } from './commands/diff.js';
import { runContext } from './commands/context.js';
import { runRules } from './commands/rules.js';
import { runCheck, runPresets } from './commands/check.js';

const program = new Command();
program.name('appatlas').description('Architecture observability for JS/TS apps').version('0.14.0');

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

program
  .command('watch')
  .argument('[path]', 'project root', '.')
  .option('-p, --port <port>', 'port', '3000')
  .option('-h, --host <host>', 'host', '127.0.0.1')
  .action(async (path: string, opts: { port: string; host: string }) => {
    await runWatch(path, { port: Number(opts.port), host: opts.host });
  });

program
  .command('export')
  .argument('<format>', 'mermaid | json')
  .argument('[path]', 'project root', '.')
  .option('-o, --out <file>', 'write to file instead of stdout')
  .action(async (format: string, path: string, opts: { out?: string }) => {
    await runExport(format, path, opts);
  });

program
  .command('mcp')
  .argument('[path]', 'project root', '.')
  .description('Run an MCP server exposing the architecture graph to AI agents')
  .action(async (path: string) => {
    await runMcp(path);
  });

program
  .command('health')
  .argument('[path]', 'project root to analyse', '.')
  .description('Print a code-health report: complexity hotspots, god files, orphan nodes, N+1 hints')
  .action(async (path: string) => {
    await runHealth(path);
  });

program
  .command('files')
  .argument('[path]', 'project root to analyse', '.')
  .description('Print the file import graph: file/edge counts, circular dependencies, and top imported files')
  .action(async (path: string) => {
    await runFiles(path);
  });

program
  .command('diff')
  .argument('[path]', 'project root', '.')
  .requiredOption('-b, --base <ref>', 'git ref to compare against (branch/tag/commit)')
  .option('--json', 'output JSON')
  .description('Compare current working tree against a git ref and report added/removed/changed nodes & edges')
  .action(async (path: string, opts: { base: string; json?: boolean }) => {
    await runDiff(path, opts);
  });

program
  .command('context')
  .argument('[path]', 'project root to scan', '.')
  .description('Print a deterministic Markdown architecture context for AI assistants')
  .action(async (path: string) => {
    await runContext(path);
  });

program
  .command('rules')
  .argument('[path]', 'project root to scan', '.')
  .description('Write architecture context into AI rules files (CLAUDE.md, .cursor/rules, etc.)')
  .option('-t, --target <target>', 'target: claude | cursor | copilot | windsurf | agents | all', 'all')
  .action(async (path: string, opts: { target: string }) => {
    await runRules(path, opts);
  });

program
  .command('check')
  .argument('[path]', 'project root to check', '.')
  .description('Check architecture rules defined in appatlas.config and exit 1 if violations are found (CI-friendly)')
  .option('--preset <name>', 'use a built-in architecture preset (clean|hexagonal|layered|nestjs)')
  .action(async (path: string, opts: { preset?: string }) => {
    process.exit(await runCheck(path, { preset: opts.preset }));
  });

program
  .command('presets')
  .description('List available reference-backed architecture presets')
  .action(() => {
    runPresets();
  });

program.parseAsync().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
