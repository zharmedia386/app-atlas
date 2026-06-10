import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { SequelizeAdapter } from '../src/adapters/sequelize.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/sequelize-basic');

function run() {
  const project = createProject(root);
  return new SequelizeAdapter(root).discover(project);
}

describe('SequelizeAdapter', () => {
  it('creates a table node using the explicit tableName from @Table({ tableName })', () => {
    const { nodes } = run();
    const node = nodes.find((n) => n.id === 'table:users');
    expect(node).toBeDefined();
    expect(node?.type).toBe('table');
    expect(node?.name).toBe('users');
    expect(node?.meta?.orm).toBe('sequelize');
  });

  it('creates a table node using the class name when @Table has no tableName arg', () => {
    const { nodes } = run();
    const node = nodes.find((n) => n.id === 'table:post');
    expect(node).toBeDefined();
    expect(node?.type).toBe('table');
    expect(node?.name).toBe('Post');
    expect(node?.meta?.orm).toBe('sequelize');
  });

  it('attaches file and line to each node', () => {
    const { nodes } = run();
    for (const node of nodes) {
      expect(node.file).toBeDefined();
      expect(node.line).toBeGreaterThan(0);
    }
  });

  it('emits no edges', () => {
    const { edges } = run();
    expect(edges).toHaveLength(0);
  });
});
