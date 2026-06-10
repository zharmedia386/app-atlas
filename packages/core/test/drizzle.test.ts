import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { DrizzleAdapter } from '../src/adapters/drizzle.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/drizzle-basic');

function run() {
  const project = createProject(root);
  return new DrizzleAdapter(root).discover(project);
}

describe('DrizzleAdapter', () => {
  it('emits a table node for each pgTable call', () => {
    const { nodes } = run();
    const users = nodes.find((n) => n.id === 'table:users');
    const posts = nodes.find((n) => n.id === 'table:posts');
    expect(users).toBeDefined();
    expect(posts).toBeDefined();
  });

  it('table nodes have type "table"', () => {
    const { nodes } = run();
    for (const n of nodes) {
      expect(n.type).toBe('table');
    }
  });

  it('table nodes carry meta.orm === "drizzle"', () => {
    const { nodes } = run();
    const users = nodes.find((n) => n.id === 'table:users');
    expect(users?.meta?.orm).toBe('drizzle');
    const posts = nodes.find((n) => n.id === 'table:posts');
    expect(posts?.meta?.orm).toBe('drizzle');
  });

  it('table nodes include file and line', () => {
    const { nodes } = run();
    const users = nodes.find((n) => n.id === 'table:users');
    expect(users?.file).toBeDefined();
    expect(users?.line).toBeGreaterThan(0);
  });

  it('deduplicates nodes with the same id', () => {
    const { nodes } = run();
    const ids = nodes.map((n) => n.id);
    const unique = new Set(ids);
    expect(ids.length).toBe(unique.size);
  });

  it('emits no edges', () => {
    const { edges } = run();
    expect(edges).toHaveLength(0);
  });
});
