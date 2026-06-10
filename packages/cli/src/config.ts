import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export interface AppAtlasConfig {
  include: string[];
  exclude: string[];
  route: string;
  outDir: string;
}

const DEFAULTS: AppAtlasConfig = {
  include: ['src/**/*.ts'],
  exclude: ['**/node_modules/**', '**/dist/**', '**/*.d.ts'],
  route: '/_appatlas',
  outDir: '.appatlas',
};

export async function loadConfig(root: string): Promise<AppAtlasConfig> {
  for (const name of ['appatlas.config.ts', 'appatlas.config.js', 'appatlas.config.mjs']) {
    const p = join(root, name);
    if (existsSync(p)) {
      const mod = await import(pathToFileURL(p).href);
      return { ...DEFAULTS, ...(mod.default ?? mod) };
    }
  }
  return { ...DEFAULTS };
}
