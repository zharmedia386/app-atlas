import { scan } from '@appatlas/core';
import { resolve } from 'node:path';
import { loadConfig } from '../config.js';

export async function runCheck(pathArg: string): Promise<number> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);

  if (!config.architecture) {
    console.log('No architecture rules configured (set `architecture` in appatlas.config)');
    return 0;
  }

  const graph = scan(root, {
    include: config.include,
    exclude: config.exclude,
    generatedAt: new Date().toISOString(),
    architecture: config.architecture,
  });

  const violations = graph.violations ?? [];

  for (const v of violations) {
    const detail = v.message ?? v.rule;
    console.log(`✗ ${v.from} → ${v.to}  [${v.fromLayer} → ${v.toLayer}] ${detail}`);
  }

  console.log(`\n${violations.length} violation(s)`);

  return violations.length > 0 ? 1 : 0;
}
