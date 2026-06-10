import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { toMermaid } from '@appatlas/core';
import { loadConfig } from '../config.js';

export interface ExportOptions {
  out?: string;
}

export async function runExport(
  format: string,
  pathArg: string = '.',
  opts: ExportOptions = {},
): Promise<void> {
  const lowerFormat = format.toLowerCase();
  if (lowerFormat !== 'mermaid' && lowerFormat !== 'json') {
    throw new Error(`Unsupported format "${format}". Valid formats: mermaid, json`);
  }

  const root = resolve(pathArg);
  const config = await loadConfig(root);
  const graphFile = join(root, config.outDir, 'graph.json');

  if (!existsSync(graphFile)) {
    throw new Error('No graph found. Run `appatlas scan` first.');
  }

  const rawJson = readFileSync(graphFile, 'utf8');

  let output: string;
  if (lowerFormat === 'json') {
    output = rawJson;
  } else {
    // mermaid
    output = toMermaid(JSON.parse(rawJson));
  }

  if (opts.out) {
    writeFileSync(opts.out, output, 'utf8');
    console.log(`AppAtlas export (${lowerFormat}) -> ${opts.out}`);
  } else {
    process.stdout.write(output);
  }
}
