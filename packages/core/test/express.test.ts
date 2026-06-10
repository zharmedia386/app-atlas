import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { ExpressAdapter } from '../src/adapters/express.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/express-basic');

function run() {
  const project = createProject(root);
  return new ExpressAdapter(root).discover(project);
}

describe('ExpressAdapter', () => {
  it('finds GET /users route', () => {
    const { nodes } = run();
    const route = nodes.find((n) => n.name === 'GET /users');
    expect(route).toBeDefined();
    expect(route?.type).toBe('route');
    expect(route?.meta?.method).toBe('GET');
    expect(route?.meta?.path).toBe('/users');
    expect(route?.meta?.framework).toBe('express');
  });

  it('finds POST /users route', () => {
    const { nodes } = run();
    const route = nodes.find((n) => n.name === 'POST /users');
    expect(route).toBeDefined();
    expect(route?.meta?.method).toBe('POST');
    expect(route?.meta?.path).toBe('/users');
    expect(route?.meta?.framework).toBe('express');
  });

  it('finds DELETE /users/:id route', () => {
    const { nodes } = run();
    const route = nodes.find((n) => n.name === 'DELETE /users/:id');
    expect(route).toBeDefined();
    expect(route?.meta?.method).toBe('DELETE');
    expect(route?.meta?.path).toBe('/users/:id');
    expect(route?.meta?.framework).toBe('express');
  });

  it('emits exactly 3 route nodes', () => {
    const { nodes } = run();
    const routes = nodes.filter((n) => n.type === 'route');
    expect(routes).toHaveLength(3);
  });

  it('emits no edges', () => {
    const { edges } = run();
    expect(edges).toHaveLength(0);
  });

  it('attaches file and line to each route', () => {
    const { nodes } = run();
    const routes = nodes.filter((n) => n.type === 'route');
    for (const r of routes) {
      expect(r.file).toBeDefined();
      expect(r.line).toBeGreaterThan(0);
    }
  });
});
