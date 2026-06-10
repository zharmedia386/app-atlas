import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { NextApiAdapter } from '../src/adapters/next.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/next-api');

function run() {
  const project = createProject(root);
  return new NextApiAdapter(root).discover(project);
}

describe('NextApiAdapter – App Router', () => {
  it('discovers GET /api/users', () => {
    const { nodes } = run();
    const node = nodes.find((n) => n.name === 'GET /api/users');
    expect(node).toBeDefined();
    expect(node?.type).toBe('route');
    expect(node?.meta?.method).toBe('GET');
    expect(node?.meta?.path).toBe('/api/users');
    expect(node?.meta?.framework).toBe('next');
  });

  it('discovers POST /api/users', () => {
    const { nodes } = run();
    const node = nodes.find((n) => n.name === 'POST /api/users');
    expect(node).toBeDefined();
    expect(node?.meta?.method).toBe('POST');
    expect(node?.meta?.framework).toBe('next');
  });

  it('discovers GET /api/users/:id (dynamic segment)', () => {
    const { nodes } = run();
    const node = nodes.find((n) => n.name === 'GET /api/users/:id');
    expect(node).toBeDefined();
    expect(node?.meta?.path).toBe('/api/users/:id');
    expect(node?.meta?.framework).toBe('next');
  });
});

describe('NextApiAdapter – Pages Router', () => {
  it('discovers ALL /api/health', () => {
    const { nodes } = run();
    const node = nodes.find((n) => n.name === 'ALL /api/health');
    expect(node).toBeDefined();
    expect(node?.type).toBe('route');
    expect(node?.meta?.method).toBe('ALL');
    expect(node?.meta?.path).toBe('/api/health');
    expect(node?.meta?.framework).toBe('next');
  });
});

describe('NextApiAdapter – totals', () => {
  it('emits exactly 4 route nodes', () => {
    const { nodes } = run();
    const routes = nodes.filter((n) => n.type === 'route');
    expect(routes).toHaveLength(4);
  });

  it('emits no edges', () => {
    const { edges } = run();
    expect(edges).toHaveLength(0);
  });
});
