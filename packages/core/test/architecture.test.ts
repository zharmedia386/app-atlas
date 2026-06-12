import { describe, it, expect } from 'vitest';
import type { FileGraph } from '../src/file-deps.js';
import { checkArchitecture } from '../src/architecture.js';
import type { ArchConfig, ArchViolation } from '../src/architecture.js';

// Minimal FileGraph: service imports controller (violation) + controller imports service (ok via allow rule)
const fileGraph: FileGraph = {
  nodes: [
    { id: 'src/users/users.controller.ts', path: 'src/users/users.controller.ts', loc: 20, imports: 1, exports: 1 },
    { id: 'src/users/users.service.ts', path: 'src/users/users.service.ts', loc: 30, imports: 1, exports: 1 },
    { id: 'src/auth/auth.controller.ts', path: 'src/auth/auth.controller.ts', loc: 15, imports: 1, exports: 1 },
  ],
  edges: [
    // service → controller: should be a violation (services must not import controllers)
    {
      id: 'src/users/users.service.ts->src/users/users.controller.ts',
      source: 'src/users/users.service.ts',
      target: 'src/users/users.controller.ts',
    },
    // controller → service: allowed (controllers may import services)
    {
      id: 'src/auth/auth.controller.ts->src/users/users.service.ts',
      source: 'src/auth/auth.controller.ts',
      target: 'src/users/users.service.ts',
    },
  ],
  cycles: [],
};

const arch: ArchConfig = {
  layers: {
    controllers: ['**/*.controller.ts'],
    services: ['**/*.service.ts'],
  },
  rules: [
    { from: 'services', forbid: ['controllers'], message: 'services must not import controllers' },
  ],
};

describe('checkArchitecture (forbid rule)', () => {
  it('returns exactly one violation: service→controller', () => {
    const violations = checkArchitecture(fileGraph, arch);
    expect(violations).toHaveLength(1);
    const v = violations[0];
    expect(v.from).toBe('src/users/users.service.ts');
    expect(v.to).toBe('src/users/users.controller.ts');
    expect(v.fromLayer).toBe('services');
    expect(v.toLayer).toBe('controllers');
    expect(v.message).toBe('services must not import controllers');
  });

  it('does NOT flag controller→service as a violation', () => {
    const violations = checkArchitecture(fileGraph, arch);
    const controllerViolation = violations.find(
      (v) => v.from === 'src/auth/auth.controller.ts',
    );
    expect(controllerViolation).toBeUndefined();
  });
});

describe('checkArchitecture (allow rule)', () => {
  it('flags service→controller when allow list does not include controllers', () => {
    const archWithAllow: ArchConfig = {
      layers: {
        controllers: ['**/*.controller.ts'],
        services: ['**/*.service.ts'],
      },
      rules: [
        // services may only import other services, not controllers
        { from: 'services', allow: ['services'], message: 'services may only import other services' },
      ],
    };
    const violations = checkArchitecture(fileGraph, archWithAllow);
    // service→controller: controllers not in allow list => violation
    const v = violations.find(
      (v) => v.from === 'src/users/users.service.ts' && v.to === 'src/users/users.controller.ts',
    );
    expect(v).toBeDefined();
    expect(v!.fromLayer).toBe('services');
    expect(v!.toLayer).toBe('controllers');
  });

  it('does NOT flag service→service when allow includes services', () => {
    const graphWithServiceImport: FileGraph = {
      nodes: [
        { id: 'src/a.service.ts', path: 'src/a.service.ts', loc: 10, imports: 1, exports: 1 },
        { id: 'src/b.service.ts', path: 'src/b.service.ts', loc: 10, imports: 0, exports: 1 },
      ],
      edges: [
        {
          id: 'src/a.service.ts->src/b.service.ts',
          source: 'src/a.service.ts',
          target: 'src/b.service.ts',
        },
      ],
      cycles: [],
    };
    const archWithAllow: ArchConfig = {
      layers: {
        services: ['**/*.service.ts'],
      },
      rules: [
        { from: 'services', allow: ['services'] },
      ],
    };
    const violations = checkArchitecture(graphWithServiceImport, archWithAllow);
    expect(violations).toHaveLength(0);
  });

  it('does NOT flag same-layer imports (fromLayer === toLayer) under allow rule', () => {
    const archWithAllow: ArchConfig = {
      layers: {
        controllers: ['**/*.controller.ts'],
        services: ['**/*.service.ts'],
      },
      rules: [
        { from: 'controllers', allow: ['services'] },
      ],
    };
    // controller → controller: same layer, allow rule does NOT flag same-layer (per spec)
    const graphSameLayer: FileGraph = {
      nodes: [
        { id: 'src/a.controller.ts', path: 'src/a.controller.ts', loc: 10, imports: 1, exports: 1 },
        { id: 'src/b.controller.ts', path: 'src/b.controller.ts', loc: 10, imports: 0, exports: 1 },
      ],
      edges: [
        {
          id: 'src/a.controller.ts->src/b.controller.ts',
          source: 'src/a.controller.ts',
          target: 'src/b.controller.ts',
        },
      ],
      cycles: [],
    };
    const violations = checkArchitecture(graphSameLayer, archWithAllow);
    expect(violations).toHaveLength(0);
  });
});

describe('checkArchitecture (glob matching)', () => {
  it('matches files using ** glob patterns', () => {
    const deepGraph: FileGraph = {
      nodes: [
        { id: 'src/deep/nested/path/foo.service.ts', path: 'src/deep/nested/path/foo.service.ts', loc: 10, imports: 1, exports: 1 },
        { id: 'src/deep/nested/path/foo.controller.ts', path: 'src/deep/nested/path/foo.controller.ts', loc: 10, imports: 0, exports: 1 },
      ],
      edges: [
        {
          id: 'src/deep/nested/path/foo.service.ts->src/deep/nested/path/foo.controller.ts',
          source: 'src/deep/nested/path/foo.service.ts',
          target: 'src/deep/nested/path/foo.controller.ts',
        },
      ],
      cycles: [],
    };
    const violations = checkArchitecture(deepGraph, arch);
    expect(violations).toHaveLength(1);
    expect(violations[0].fromLayer).toBe('services');
    expect(violations[0].toLayer).toBe('controllers');
  });
});
