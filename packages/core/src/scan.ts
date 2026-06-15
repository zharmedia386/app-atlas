import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProject, type ScannerOptions } from './scanner.js';
import { NestAdapter } from './adapters/nest.js';
import { PrismaAdapter } from './adapters/prisma.js';
import { EventsAdapter } from './adapters/events.js';
import { JobsAdapter } from './adapters/jobs.js';
import { NestLifecycleAdapter } from './adapters/nest-lifecycle.js';
import { ExpressAdapter } from './adapters/express.js';
import { FastifyAdapter } from './adapters/fastify.js';
import { HonoAdapter } from './adapters/hono.js';
import { NextApiAdapter } from './adapters/next.js';
import { TypeOrmAdapter } from './adapters/typeorm.js';
import { SequelizeAdapter } from './adapters/sequelize.js';
import { DrizzleAdapter } from './adapters/drizzle.js';
import { RouteQueriesAdapter } from './adapters/route-queries.js';
import { RouteDepsAdapter } from './adapters/route-deps.js';
import { buildGraph } from './graph-builder.js';
import { analyzeHealth } from './health.js';
import { fileDependencies } from './file-deps.js';
import { checkArchitecture } from './architecture.js';
import { resolveArchConfig } from './presets.js';
import type { ArchConfigInput } from './presets.js';
import type { Adapter } from './adapters/adapter.js';
import type { Graph } from './types.js';
import { collectScreens } from './screens.js';

/** Read `dependencies` + `devDependencies` key names from `<root>/package.json`.
 *  Returns a sorted, deduplicated array. Returns [] if package.json is absent or unreadable.
 */
function readPackageDependencies(root: string): string[] {
  try {
    const raw = readFileSync(join(root, 'package.json'), 'utf8');
    const pkg = JSON.parse(raw) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const names = new Set<string>([
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ]);
    return [...names].sort();
  } catch {
    return [];
  }
}

export interface ScanOptions extends ScannerOptions {
  generatedAt?: string;
  architecture?: ArchConfigInput;
}

export function scan(root: string, options: ScanOptions = {}): Graph {
  const project = createProject(root, options);
  const adapters: Adapter[] = [
    new NestAdapter(root),
    new PrismaAdapter(root),
    new EventsAdapter(root),
    new JobsAdapter(root),
    new NestLifecycleAdapter(root),
    // Hono before Express: both match `.get('/x', handler)` shorthand, so the
    // Hono-specific adapter claims (and correctly labels) Hono-app routes first.
    new HonoAdapter(root),
    new ExpressAdapter(root),
    new FastifyAdapter(root),
    new NextApiAdapter(root),
    new TypeOrmAdapter(root),
    new SequelizeAdapter(root),
    new DrizzleAdapter(root),
    // Must run after all route + table adapters so nodeIds match.
    // buildGraph drops edges with missing endpoints — safe to always include.
    new RouteQueriesAdapter(root),
    // Emits dependsOn edges from route handlers to local service modules.
    new RouteDepsAdapter(root),
  ];

  const results = adapters.map((a) => a.discover(project));
  const nodes = results.flatMap((r) => r.nodes);
  const edges = results.flatMap((r) => r.edges);

  const graph = buildGraph({ root, nodes, edges, generatedAt: options.generatedAt });
  graph.dependencies = readPackageDependencies(root);
  graph.health = analyzeHealth(project, graph, root);
  graph.files = fileDependencies(project, root);
  graph.screens = collectScreens(project, root);
  if (options.architecture && graph.files) {
    graph.violations = checkArchitecture(graph.files, resolveArchConfig(options.architecture));
  }
  return graph;
}
