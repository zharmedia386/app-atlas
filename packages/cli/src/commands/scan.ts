import { scan } from '@appatlas/core';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadConfig } from '../config.js';

export async function runScan(pathArg: string): Promise<string> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);
  const graph = scan(root, {
    include: config.include,
    exclude: config.exclude,
    generatedAt: new Date().toISOString(),
    architecture: config.architecture,
  });
  const outDir = join(root, config.outDir);
  mkdirSync(outDir, { recursive: true });
  const outFile = join(outDir, 'graph.json');
  writeFileSync(outFile, JSON.stringify(graph, null, 2), 'utf8');
  console.log(
    `AppAtlas scanned ${root}\n  ${graph.nodes.length} nodes, ${graph.edges.length} edges -> ${outFile}`,
  );
  return outFile;
}
