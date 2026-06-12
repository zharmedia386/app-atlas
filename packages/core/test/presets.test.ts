import { describe, it, expect } from 'vitest';
import { ARCH_PRESETS, resolveArchConfig } from '../src/presets.js';
import type { ArchConfigInput } from '../src/presets.js';
import { checkArchitecture } from '../src/architecture.js';
import type { FileGraph } from '../src/file-deps.js';

// ---- ARCH_PRESETS shape -------------------------------------------------------

describe('ARCH_PRESETS', () => {
  it('exports all 4 expected preset keys', () => {
    expect(Object.keys(ARCH_PRESETS)).toEqual(
      expect.arrayContaining(['clean', 'hexagonal', 'layered', 'nestjs']),
    );
    expect(Object.keys(ARCH_PRESETS)).toHaveLength(4);
  });

  it('each preset has layers and rules', () => {
    for (const [name, preset] of Object.entries(ARCH_PRESETS)) {
      expect(preset.layers, `${name}.layers should be an object`).toBeTypeOf('object');
      expect(Array.isArray(preset.rules), `${name}.rules should be an array`).toBe(true);
      expect(preset.rules.length, `${name} should have at least one rule`).toBeGreaterThan(0);
    }
  });

  it('each rule message cites a source (contains a colon)', () => {
    for (const [name, preset] of Object.entries(ARCH_PRESETS)) {
      for (const rule of preset.rules) {
        expect(rule.message, `${name} rule missing message`).toBeDefined();
        expect(rule.message, `${name} rule message should cite its source`).toMatch(/:/);
      }
    }
  });
});

// ---- resolveArchConfig --------------------------------------------------------

describe('resolveArchConfig — no preset', () => {
  it('returns a plain ArchConfig when no preset provided', () => {
    const input: ArchConfigInput = {
      layers: { services: ['**/*.service.ts'] },
      rules: [{ from: 'services', forbid: ['controllers'] }],
    };
    const result = resolveArchConfig(input);
    expect(result.layers).toEqual({ services: ['**/*.service.ts'] });
    expect(result.rules).toHaveLength(1);
  });

  it('returns empty layers/rules when nothing provided', () => {
    const result = resolveArchConfig({});
    expect(result.layers).toEqual({});
    expect(result.rules).toEqual([]);
  });
});

describe('resolveArchConfig — with preset', () => {
  it('resolveArchConfig({preset:"clean"}) returns the clean preset layers and rules', () => {
    const result = resolveArchConfig({ preset: 'clean' });
    expect(result.layers).toHaveProperty('entities');
    expect(result.layers).toHaveProperty('usecases');
    expect(result.layers).toHaveProperty('adapters');
    expect(result.layers).toHaveProperty('frameworks');
    expect(result.rules.length).toBeGreaterThanOrEqual(3);
  });

  it('resolveArchConfig({preset:"hexagonal"}) returns domain, ports, adapters layers', () => {
    const result = resolveArchConfig({ preset: 'hexagonal' });
    expect(result.layers).toHaveProperty('domain');
    expect(result.layers).toHaveProperty('ports');
    expect(result.layers).toHaveProperty('adapters');
    expect(result.rules.length).toBeGreaterThanOrEqual(2);
  });

  it('resolveArchConfig({preset:"layered"}) returns presentation, application, data, domain layers', () => {
    const result = resolveArchConfig({ preset: 'layered' });
    expect(result.layers).toHaveProperty('presentation');
    expect(result.layers).toHaveProperty('application');
    expect(result.layers).toHaveProperty('data');
    expect(result.layers).toHaveProperty('domain');
    expect(result.rules.length).toBeGreaterThanOrEqual(4);
  });

  it('resolveArchConfig({preset:"nestjs"}) returns controllers, services, repositories layers', () => {
    const result = resolveArchConfig({ preset: 'nestjs' });
    expect(result.layers).toHaveProperty('controllers');
    expect(result.layers).toHaveProperty('services');
    expect(result.layers).toHaveProperty('repositories');
    expect(result.rules.length).toBeGreaterThanOrEqual(3);
  });
});

describe('resolveArchConfig — user overrides', () => {
  it('user layer globs override preset layers by name', () => {
    const result = resolveArchConfig({
      preset: 'nestjs',
      layers: { controllers: ['**/*.ctrl.ts'] },
    });
    // The user-supplied glob should replace the preset glob for controllers
    expect(result.layers.controllers).toEqual(['**/*.ctrl.ts']);
    // Other preset layers remain
    expect(result.layers).toHaveProperty('services');
    expect(result.layers).toHaveProperty('repositories');
  });

  it('user rules are appended after preset rules', () => {
    const userRule = { from: 'controllers', forbid: ['repositories'], message: 'my custom rule' };
    const result = resolveArchConfig({
      preset: 'nestjs',
      rules: [userRule],
    });
    // All preset rules are present
    const presetRuleCount = ARCH_PRESETS.nestjs.rules.length;
    expect(result.rules).toHaveLength(presetRuleCount + 1);
    // User rule is at the end
    expect(result.rules[result.rules.length - 1]).toEqual(userRule);
  });

  it('user can add a new layer not in the preset', () => {
    const result = resolveArchConfig({
      preset: 'nestjs',
      layers: { guards: ['**/*.guard.ts'] },
    });
    expect(result.layers).toHaveProperty('guards');
    expect(result.layers).toHaveProperty('controllers');
    expect(result.layers).toHaveProperty('services');
  });
});

describe('resolveArchConfig — unknown preset', () => {
  it('throws an error listing available preset names', () => {
    expect(() => resolveArchConfig({ preset: 'unknown-preset' })).toThrow(/unknown-preset/);
    expect(() => resolveArchConfig({ preset: 'unknown-preset' })).toThrow(
      /clean|hexagonal|layered|nestjs/,
    );
  });
});

// ---- Integration: checkArchitecture with a preset ----------------------------

describe('checkArchitecture with layered preset', () => {
  // Build a small FileGraph: a controller directly imports a repository (violation)
  // and a controller importing a service (ok)
  const layeredGraph: FileGraph = {
    nodes: [
      {
        id: 'src/users/users.controller.ts',
        path: 'src/users/users.controller.ts',
        loc: 20,
        imports: 2,
        exports: 1,
      },
      {
        id: 'src/users/users.service.ts',
        path: 'src/users/users.service.ts',
        loc: 30,
        imports: 1,
        exports: 1,
      },
      {
        id: 'src/users/users.repository.ts',
        path: 'src/users/users.repository.ts',
        loc: 40,
        imports: 0,
        exports: 1,
      },
    ],
    edges: [
      // presentation → application: allowed
      {
        id: 'controller->service',
        source: 'src/users/users.controller.ts',
        target: 'src/users/users.service.ts',
      },
      // presentation → data: NOT allowed (presentation may only use application)
      {
        id: 'controller->repository',
        source: 'src/users/users.controller.ts',
        target: 'src/users/users.repository.ts',
      },
    ],
    cycles: [],
  };

  it('flags controller→repository as a layered violation', () => {
    const arch = resolveArchConfig({ preset: 'layered' });
    const violations = checkArchitecture(layeredGraph, arch);
    const v = violations.find(
      (v) =>
        v.from === 'src/users/users.controller.ts' &&
        v.to === 'src/users/users.repository.ts',
    );
    expect(v).toBeDefined();
    expect(v!.fromLayer).toBe('presentation');
    expect(v!.toLayer).toBe('data');
  });

  it('does NOT flag controller→service as a layered violation', () => {
    const arch = resolveArchConfig({ preset: 'layered' });
    const violations = checkArchitecture(layeredGraph, arch);
    const v = violations.find(
      (v) =>
        v.from === 'src/users/users.controller.ts' &&
        v.to === 'src/users/users.service.ts',
    );
    expect(v).toBeUndefined();
  });
});

describe('checkArchitecture with clean preset', () => {
  const cleanGraph: FileGraph = {
    nodes: [
      {
        id: 'src/entities/user.entity.ts',
        path: 'src/entities/user.entity.ts',
        loc: 10,
        imports: 1,
        exports: 1,
      },
      {
        id: 'src/infrastructure/database.ts',
        path: 'src/infrastructure/database.ts',
        loc: 20,
        imports: 0,
        exports: 1,
      },
    ],
    edges: [
      // entities → infrastructure: violates Clean Architecture Dependency Rule
      {
        id: 'entity->infra',
        source: 'src/entities/user.entity.ts',
        target: 'src/infrastructure/database.ts',
      },
    ],
    cycles: [],
  };

  it('flags entity→infrastructure as a clean architecture violation', () => {
    const arch = resolveArchConfig({ preset: 'clean' });
    const violations = checkArchitecture(cleanGraph, arch);
    const v = violations.find(
      (v) =>
        v.from === 'src/entities/user.entity.ts' &&
        v.to === 'src/infrastructure/database.ts',
    );
    expect(v).toBeDefined();
    expect(v!.fromLayer).toBe('entities');
    expect(v!.toLayer).toBe('frameworks');
    expect(v!.message).toMatch(/Clean Architecture/);
  });
});
