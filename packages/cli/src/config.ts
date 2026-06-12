import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ArchConfigInput } from '@appatlas/core';

export interface AppAtlasConfig {
  include: string[];
  exclude: string[];
  route: string;
  outDir: string;
  architecture?: ArchConfigInput;
}

const DEFAULTS: AppAtlasConfig = {
  include: ['src/**/*.ts'],
  exclude: ['**/node_modules/**', '**/dist/**', '**/*.d.ts'],
  route: '/_appatlas',
  outDir: '.appatlas',
};

export async function loadConfig(root: string): Promise<AppAtlasConfig> {
  // .js/.mjs load directly; a .ts config can't be imported by plain Node at
  // runtime (ERR_UNKNOWN_FILE_EXTENSION) — try it but fall through on failure
  // rather than crashing the whole command.
  for (const name of ['appatlas.config.ts', 'appatlas.config.js', 'appatlas.config.mjs']) {
    const p = join(root, name);
    if (!existsSync(p)) continue;
    try {
      const mod = await import(pathToFileURL(p).href);
      return { ...DEFAULTS, ...(mod.default ?? mod) };
    } catch (err) {
      console.warn(`AppAtlas: could not load ${name} (${err instanceof Error ? err.message : err}); skipping.`);
    }
  }
  return { ...DEFAULTS };
}
