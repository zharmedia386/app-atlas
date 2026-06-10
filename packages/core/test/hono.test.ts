import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { HonoAdapter } from '../src/adapters/hono.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/hono-basic');

function run() {
  const project = createProject(root);
  return new HonoAdapter(root).discover(project);
}

describe('HonoAdapter', () => {
  it('finds GET /health route', () => {
    const { nodes } = run();
    const route = nodes.find((n) => n.name === 'GET /health');
    expect(route).toBeDefined();
    expect(route?.type).toBe('route');
    expect(route?.meta?.method).toBe('GET');
    expect(route?.meta?.path).toBe('/health');
    expect(route?.meta?.framework).toBe('hono');
  });

  it('finds POST /login route', () => {
    const { nodes } = run();
    const route = nodes.find((n) => n.name === 'POST /login');
    expect(route).toBeDefined();
    expect(route?.type).toBe('route');
    expect(route?.meta?.method).toBe('POST');
    expect(route?.meta?.path).toBe('/login');
    expect(route?.meta?.framework).toBe('hono');
  });

  it('emits exactly 2 route nodes', () => {
    const { nodes } = run();
    const routes = nodes.filter((n) => n.type === 'route');
    expect(routes).toHaveLength(2);
  });

  it('ignores .on() calls (method-first signature would mis-parse the path)', () => {
    const { nodes } = run();
    // no node should have the HTTP method captured as a path
    expect(nodes.some((n) => n.meta?.path === 'GET')).toBe(false);
    expect(nodes.some((n) => n.meta?.path === '/legacy')).toBe(false);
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
