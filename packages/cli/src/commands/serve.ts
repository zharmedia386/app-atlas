import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { loadConfig } from '../config.js';
import { createDashboardServer } from '../server.js';

const here = dirname(fileURLToPath(import.meta.url));

export async function runServe(pathArg: string, opts: { port: number; host: string }): Promise<void> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);
  const graphFile = join(root, config.outDir, 'graph.json');
  // dashboard dist is shipped inside the cli package at dist/dashboard (sibling of dist/commands)
  const dashboardDir = join(here, '..', 'dashboard');

  if (!existsSync(graphFile)) {
    console.log('No graph found. Run `appatlas scan` first.');
  }

  const server = createDashboardServer({
    root, graphFile, dashboardDir, route: config.route, host: opts.host, port: opts.port,
  });
  server.listen(opts.port, opts.host, () => {
    console.log(`AppAtlas dashboard: http://${opts.host}:${opts.port}${config.route}`);
  });
}
