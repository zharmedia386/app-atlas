import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { TypeOrmAdapter } from '../src/adapters/typeorm.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/typeorm-basic');

function run() {
  const project = createProject(root);
  return new TypeOrmAdapter(root).discover(project);
}

describe('TypeOrmAdapter', () => {
  it('creates a table node for @Entity() decorated class', () => {
    const { nodes } = run();
    const node = nodes.find((n) => n.id === 'table:user');
    expect(node).toBeDefined();
    expect(node?.type).toBe('table');
    expect(node?.meta?.orm).toBe('typeorm');
  });

  it('creates a queries edge from service to table via @InjectRepository', () => {
    const { edges } = run();
    const edge = edges.find(
      (e) =>
        e.relation === 'queries' &&
        e.source === 'service:users-service' &&
        e.target === 'table:user',
    );
    expect(edge).toBeDefined();
  });
});
