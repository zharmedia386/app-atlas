import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { watch } from 'node:fs';
import { loadConfig } from '../config.js';
import { createDashboardServer } from '../server.js';
import { runScan } from './scan.js';

const here = dirname(fileURLToPath(import.meta.url));

const IGNORED = ['node_modules', '.appatlas', '.git'];
const WATCHED = /\.(ts|tsx|js|mjs|prisma)$/;

export async function runWatch(pathArg: string, opts: { port: number; host: string }): Promise<void> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);
  const graphFile = join(root, config.outDir, 'graph.json');
  const dashboardDir = join(here, '..', 'dashboard');

  await runScan(pathArg); // initial graph

  const server = createDashboardServer({
    root, graphFile, dashboardDir, route: config.route, host: opts.host, port: opts.port,
  });
  server.listen(opts.port, opts.host, () => {
    console.log(`AppAtlas watching ${root}`);
    console.log(`  dashboard: http://${opts.host}:${opts.port}${config.route} (live-reloads on change)`);
  });

  let timer: NodeJS.Timeout | undefined;
  let scanning = false;
  const watcher = watch(root, { recursive: true }, (_event, filename) => {
    if (!filename) return;
    const f = filename.toString();
    // skip generated/vendor dirs (and our own output) to avoid a re-scan loop
    if (IGNORED.some((dir) => f.includes(dir)) || f.includes(config.outDir)) return;
    if (!WATCHED.test(f)) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (scanning) return;
      scanning = true;
      try {
        await runScan(pathArg);
        console.log(`re-scanned (${f})`);
      } catch (err) {
        console.error('scan failed:', err instanceof Error ? err.message : err);
      } finally {
        scanning = false;
      }
    }, 250);
  });

  process.on('SIGINT', () => {
    watcher.close();
    server.close();
    process.exit(0);
  });
}
