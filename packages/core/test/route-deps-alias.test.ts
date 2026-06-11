import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { NextApiAdapter } from '../src/adapters/next.js';
import { RouteDepsAdapter } from '../src/adapters/route-deps.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/next-alias');

function run() {
  const project = createProject(root);
  const a = new NextApiAdapter(root).discover(project);
  const b = new RouteDepsAdapter(root).discover(project);
  return { nodes: [...a.nodes, ...b.nodes], edges: [...a.edges, ...b.edges] };
}

describe('RouteDepsAdapter — tsconfig path aliases', () => {
  it('follows `@/...` alias imports to local service modules', () => {
    const { nodes, edges } = run();
    expect(nodes.find((n) => n.id === 'service:get-projects')).toBeDefined();
    const dep = edges.find(
      (e) => e.relation === 'dependsOn' &&
        e.source === 'route:get-api-projects' &&
        e.target === 'service:get-projects',
    );
    expect(dep).toBeDefined();
  });
});
