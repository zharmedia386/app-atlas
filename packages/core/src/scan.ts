import { createProject, type ScannerOptions } from './scanner.js';
import { NestAdapter } from './adapters/nest.js';
import { PrismaAdapter } from './adapters/prisma.js';
import { EventsAdapter } from './adapters/events.js';
import { JobsAdapter } from './adapters/jobs.js';
import { NestLifecycleAdapter } from './adapters/nest-lifecycle.js';
import { ExpressAdapter } from './adapters/express.js';
import { FastifyAdapter } from './adapters/fastify.js';
import { buildGraph } from './graph-builder.js';
import type { Adapter } from './adapters/adapter.js';
import type { Graph } from './types.js';

export interface ScanOptions extends ScannerOptions {
  generatedAt?: string;
}

export function scan(root: string, options: ScanOptions = {}): Graph {
  const project = createProject(root, options);
  const adapters: Adapter[] = [
    new NestAdapter(root),
    new PrismaAdapter(root),
    new EventsAdapter(root),
    new JobsAdapter(root),
    new NestLifecycleAdapter(root),
    new ExpressAdapter(root),
    new FastifyAdapter(root),
  ];

  const results = adapters.map((a) => a.discover(project));
  const nodes = results.flatMap((r) => r.nodes);
  const edges = results.flatMap((r) => r.edges);

  return buildGraph({ root, nodes, edges, generatedAt: options.generatedAt });
}
