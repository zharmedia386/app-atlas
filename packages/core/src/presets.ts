import type { ArchConfig } from './architecture.js';

// ---- Types ------------------------------------------------------------------

/**
 * Extended ArchConfig input that accepts an optional preset reference.
 * When `preset` is provided, its layers and rules are used as the base, then
 * user-supplied `layers` and `rules` are merged on top.
 */
export type ArchConfigInput = Partial<ArchConfig> & {
  preset?: string;
};

// ---- Preset definitions -----------------------------------------------------

/**
 * Clean Architecture preset — Robert C. Martin ("Uncle Bob").
 * The Dependency Rule: source-code dependencies must point only inward.
 * Ref: "Clean Architecture: A Craftsman's Guide to Software Structure and Design" (2017)
 */
const clean: ArchConfig = {
  layers: {
    entities: ['**/domain/**', '**/entities/**'],
    usecases: ['**/usecases/**', '**/use-cases/**', '**/application/**'],
    adapters: [
      '**/adapters/**',
      '**/interface-adapters/**',
      '**/controllers/**',
      '**/presenters/**',
    ],
    frameworks: ['**/infrastructure/**', '**/frameworks/**', '**/external/**', '**/config/**'],
  },
  rules: [
    {
      from: 'entities',
      forbid: ['usecases', 'adapters', 'frameworks'],
      message:
        'Clean Architecture: entities (innermost) must not depend on outer layers',
    },
    {
      from: 'usecases',
      forbid: ['adapters', 'frameworks'],
      message: 'Clean Architecture: use-cases must not depend on adapters/frameworks',
    },
    {
      from: 'adapters',
      forbid: ['frameworks'],
      message: 'Clean Architecture: interface adapters must not depend on frameworks',
    },
  ],
};

/**
 * Hexagonal Architecture (Ports & Adapters) preset — Alistair Cockburn.
 * The domain core must not know about the outside world; only adapters do.
 * Ref: https://alistair.cockburn.us/hexagonal-architecture/ (2005)
 */
const hexagonal: ArchConfig = {
  layers: {
    domain: ['**/domain/**', '**/core/**'],
    ports: ['**/ports/**'],
    adapters: ['**/adapters/**', '**/infrastructure/**', '**/infra/**'],
  },
  rules: [
    {
      from: 'domain',
      forbid: ['adapters'],
      message: 'Hexagonal: the domain core must not depend on adapters/infrastructure',
    },
    {
      from: 'ports',
      forbid: ['adapters'],
      message: 'Hexagonal: ports must not depend on concrete adapters',
    },
  ],
};

/**
 * Classic Layered / N-tier Architecture preset — Martin Fowler, PoEAA (2002).
 * Each layer may only depend on the layer directly below it (strict layering).
 * Ref: "Patterns of Enterprise Application Architecture", Fowler (2002)
 */
const layered: ArchConfig = {
  layers: {
    presentation: ['**/*.controller.ts', '**/controllers/**', '**/routes/**'],
    application: ['**/*.service.ts', '**/services/**'],
    data: ['**/*.repository.ts', '**/repositories/**', '**/dao/**'],
    domain: ['**/*.entity.ts', '**/*.model.ts', '**/entities/**', '**/models/**'],
  },
  rules: [
    {
      from: 'presentation',
      allow: ['application'],
      message: 'Layered: presentation may only depend on the application layer',
    },
    {
      from: 'application',
      allow: ['data', 'domain'],
      message: 'Layered: application may only depend on data/domain',
    },
    {
      from: 'data',
      allow: ['domain'],
      message: 'Layered: data layer may only depend on the domain',
    },
    {
      from: 'domain',
      forbid: ['presentation', 'application', 'data'],
      message: 'Layered: domain must not depend on outer layers',
    },
  ],
};

/**
 * NestJS conventions preset — NestJS official documentation.
 * Controllers → Services → Repositories; no skipping, no upward deps.
 * Ref: https://docs.nestjs.com/providers (NestJS official docs)
 */
const nestjs: ArchConfig = {
  layers: {
    controllers: ['**/*.controller.ts'],
    services: ['**/*.service.ts'],
    repositories: ['**/*.repository.ts'],
  },
  rules: [
    {
      from: 'controllers',
      allow: ['services'],
      message: 'NestJS: controllers should depend on services, not repositories directly',
    },
    {
      from: 'services',
      forbid: ['controllers'],
      message: 'NestJS: services must not depend on controllers',
    },
    {
      from: 'repositories',
      forbid: ['controllers', 'services'],
      message: 'NestJS: repositories must not depend on controllers/services',
    },
  ],
};

// ---- Preset registry --------------------------------------------------------

/**
 * All built-in architecture presets, keyed by name.
 * Each preset ships sensible default globs and rules citing their original source.
 */
export const ARCH_PRESETS: Record<string, ArchConfig> = {
  clean,
  hexagonal,
  layered,
  nestjs,
};

/** One-line descriptions for each preset (used by the `appatlas presets` command). */
export const PRESET_DESCRIPTIONS: Record<string, string> = {
  clean: 'Clean Architecture — Robert C. Martin (2017): dependency rule, layers point inward',
  hexagonal:
    'Hexagonal / Ports & Adapters — Alistair Cockburn (2005): domain isolated from adapters',
  layered:
    'Layered / N-tier — Fowler, PoEAA (2002): strict downward-only layer dependencies',
  nestjs:
    'NestJS conventions — NestJS docs: controllers → services → repositories, no skipping',
};

// ---- resolveArchConfig -------------------------------------------------------

/**
 * Resolves an `ArchConfigInput` (which may contain a `preset` name) into a
 * concrete `ArchConfig` ready to pass to `checkArchitecture`.
 *
 * Merge strategy:
 * - preset.layers is the base; user-supplied layers override by key name.
 * - preset.rules come first; user-supplied rules are appended.
 *
 * Throws a clear Error if the preset name is unknown.
 */
export function resolveArchConfig(input: ArchConfigInput): ArchConfig {
  if (!input.preset) {
    return {
      layers: input.layers ?? {},
      rules: input.rules ?? [],
    };
  }

  const preset = ARCH_PRESETS[input.preset];
  if (!preset) {
    const available = Object.keys(ARCH_PRESETS).join(', ');
    throw new Error(
      `Unknown architecture preset "${input.preset}". Available presets: ${available}`,
    );
  }

  return {
    layers: { ...preset.layers, ...(input.layers ?? {}) },
    rules: [...preset.rules, ...(input.rules ?? [])],
  };
}
