import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { NestAdapter } from '../src/adapters/nest.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/nest-basic');

function run() {
  const project = createProject(root);
  return new NestAdapter(root).discover(project);
}

describe('NestAdapter controllers & routes', () => {
  it('finds the controller node', () => {
    const { nodes } = run();
    const ctrl = nodes.find((n) => n.id === 'controller:users-controller');
    expect(ctrl).toBeDefined();
    expect(ctrl?.type).toBe('controller');
  });
  it('creates route nodes with method and full path', () => {
    const { nodes } = run();
    const routes = nodes.filter((n) => n.type === 'route');
    const get = routes.find((r) => r.meta?.method === 'GET');
    expect(get?.meta?.path).toBe('/users/:id');
    const post = routes.find((r) => r.meta?.method === 'POST');
    expect(post?.meta?.path).toBe('/users');
  });
  it('links routes to their controller with routesTo', () => {
    const { edges } = run();
    const routesTo = edges.filter((e) => e.relation === 'routesTo');
    expect(routesTo).toHaveLength(2);
    expect(routesTo.every((e) => e.target === 'controller:users-controller')).toBe(true);
  });
});

describe('NestAdapter services & DI', () => {
  it('finds @Injectable services', () => {
    const { nodes } = run();
    expect(nodes.find((n) => n.id === 'service:users-service')).toBeDefined();
    expect(nodes.find((n) => n.id === 'service:prisma-service')).toBeDefined();
  });
  it('creates dependsOn edges from constructor injection', () => {
    const { edges } = run();
    const dep = edges.find(
      (e) => e.relation === 'dependsOn' &&
        e.source === 'controller:users-controller' &&
        e.target === 'service:users-service',
    );
    expect(dep).toBeDefined();
    const dep2 = edges.find(
      (e) => e.relation === 'dependsOn' &&
        e.source === 'service:users-service' &&
        e.target === 'service:prisma-service',
    );
    expect(dep2).toBeDefined();
  });
});
