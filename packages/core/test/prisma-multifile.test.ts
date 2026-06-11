import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { PrismaAdapter } from '../src/adapters/prisma.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/prisma-multifile');

describe('PrismaAdapter — multi-file schema', () => {
  it('discovers models from prisma/models/*.prisma (folder-based schema)', () => {
    const project = createProject(root);
    const { nodes } = new PrismaAdapter(root).discover(project);
    expect(nodes.find((n) => n.id === 'table:user')).toBeDefined();
    expect(nodes.find((n) => n.id === 'table:project')).toBeDefined();
  });
});
