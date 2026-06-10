import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { PrismaAdapter } from '../src/adapters/prisma.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/nest-basic');

function run() {
  const project = createProject(root);
  return new PrismaAdapter(root).discover(project);
}

describe('PrismaAdapter', () => {
  it('creates table nodes from schema.prisma models', () => {
    const { nodes } = run();
    expect(nodes.find((n) => n.id === 'table:user')).toBeDefined();
    expect(nodes.find((n) => n.id === 'table:post')).toBeDefined();
  });
  it('creates queries edges from prisma.<model>.<method>() calls', () => {
    const { edges } = run();
    const q = edges.find(
      (e) => e.relation === 'queries' &&
        e.source === 'service:users-service' &&
        e.target === 'table:user',
    );
    expect(q).toBeDefined();
  });
  it('creates queries edges from prisma calls made directly in a controller', () => {
    const { edges } = run();
    const q = edges.find(
      (e) => e.relation === 'queries' &&
        e.source === 'controller:users-controller' &&
        e.target === 'table:post',
    );
    expect(q).toBeDefined();
  });
});
