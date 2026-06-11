import { type Project } from 'ts-morph';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode } from '../types.js';
import { collectNextRoutes } from './next-shared.js';

export class NextApiAdapter implements Adapter {
  name = 'next';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];

    for (const entry of collectNextRoutes(project, this.root)) {
      nodes.push({
        id: entry.routeId,
        type: 'route',
        name: `${entry.method} ${entry.path}`,
        file: entry.file,
        line: entry.line,
        meta: { method: entry.method, path: entry.path, framework: 'next' },
      });
    }

    return { nodes, edges: [] };
  }
}
