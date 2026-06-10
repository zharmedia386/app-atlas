import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { FastifyAdapter } from '../src/adapters/fastify.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/fastify-basic');

function run() {
  const project = createProject(root);
  return new FastifyAdapter(root).discover(project);
}

describe('FastifyAdapter', () => {
  it('finds POST /login from .route({}) object form', () => {
    const { nodes } = run();
    const route = nodes.find((n) => n.name === 'POST /login');
    expect(route).toBeDefined();
    expect(route?.type).toBe('route');
    expect(route?.meta?.method).toBe('POST');
    expect(route?.meta?.path).toBe('/login');
    expect(route?.meta?.framework).toBe('fastify');
  });

  it('does NOT pick up shorthand .get() calls (those belong to ExpressAdapter pattern)', () => {
    // FastifyAdapter only handles the .route({}) object form
    const { nodes } = run();
    const routes = nodes.filter((n) => n.type === 'route');
    // Only POST /login from .route({}) — shorthand fastify.get() is not detected by FastifyAdapter
    expect(routes).toHaveLength(1);
  });

  it('emits no edges', () => {
    const { edges } = run();
    expect(edges).toHaveLength(0);
  });

  it('attaches file and line to the route', () => {
    const { nodes } = run();
    const route = nodes.find((n) => n.name === 'POST /login');
    expect(route?.file).toBeDefined();
    expect(route?.line).toBeGreaterThan(0);
  });
});
