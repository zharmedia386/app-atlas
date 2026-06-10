import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/nest-basic');

describe('createProject', () => {
  it('loads source files from the fixture', () => {
    const project = createProject(root);
    const paths = project.getSourceFiles().map((f) => f.getBaseName());
    expect(paths).toContain('users.controller.ts');
    expect(paths).toContain('users.service.ts');
  });
  it('excludes .d.ts declaration files', () => {
    const project = createProject(root);
    const paths = project.getSourceFiles().map((f) => f.getBaseName());
    expect(paths).not.toContain('generated.d.ts');
  });
});
