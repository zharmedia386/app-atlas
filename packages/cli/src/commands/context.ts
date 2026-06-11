import { scan, toAgentContext } from '@appatlas/core';
import { resolve } from 'node:path';
import { loadConfig } from '../config.js';

export async function runContext(pathArg: string = '.'): Promise<void> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);
  const graph = scan(root, {
    include: config.include,
    exclude: config.exclude,
    generatedAt: new Date().toISOString(),
  });
  process.stdout.write(toAgentContext(graph));
}
