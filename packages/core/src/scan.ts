import { createProject, type ScannerOptions } from './scanner.js';
import { NestAdapter } from './adapters/nest.js';
import { PrismaAdapter } from './adapters/prisma.js';
import { buildGraph } from './graph-builder.js';
import type { Adapter } from './adapters/adapter.js';
import type { Graph } from './types.js';

export interface ScanOptions extends ScannerOptions {
  generatedAt?: string;
}

export function scan(root: string, options: ScanOptions = {}): Graph {
  const project = createProject(root, options);
  const adapters: Adapter[] = [new NestAdapter(root), new PrismaAdapter(root)];

  const results = adapters.map((a) => a.discover(project));
  const nodes = results.flatMap((r) => r.nodes);
  const edges = results.flatMap((r) => r.edges);

  return buildGraph({ root, nodes, edges, generatedAt: options.generatedAt });
}
