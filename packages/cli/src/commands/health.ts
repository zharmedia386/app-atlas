import { scan } from '@appatlas/core';
import { resolve } from 'node:path';
import { loadConfig } from '../config.js';

export async function runHealth(pathArg: string): Promise<void> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);
  const graph = scan(root, {
    include: config.include,
    exclude: config.exclude,
    generatedAt: new Date().toISOString(),
  });

  const health = graph.health;
  if (!health) {
    console.error('Health analysis unavailable.');
    process.exit(1);
  }

  const { summary, hotspots, godFiles, orphans, nPlusOne } = health;

  // ---- Summary ----
  console.log('\n=== AppAtlas Health Report ===\n');
  console.log('Summary');
  console.log('-------');
  console.log(`  Files analyzed  : ${summary.fileCount}`);
  console.log(`  Functions       : ${summary.functionCount}`);
  console.log(`  Avg complexity  : ${summary.avgComplexity}`);
  console.log(`  Max complexity  : ${summary.maxComplexity}`);
  console.log(`  Hotspots (≥10)  : ${summary.hotspotCount}`);
  console.log(`  God files       : ${summary.godFileCount}`);
  console.log(`  Orphan nodes    : ${summary.orphanCount}`);
  console.log(`  N+1 hints       : ${summary.nPlusOneCount}`);

  // ---- Top 10 Hotspots ----
  const top10 = hotspots.slice(0, 10);
  if (top10.length > 0) {
    console.log('\nTop Hotspots (cyclomatic complexity ≥ 10)');
    console.log('------------------------------------------');
    for (const h of top10) {
      console.log(`  [${String(h.complexity).padStart(3)}]  ${h.file}:${h.line}  ${h.name}`);
    }
  } else {
    console.log('\nNo hotspots detected.');
  }

  // ---- God Files ----
  if (godFiles.length > 0) {
    console.log('\nGod Files (LOC > 300 or > 15 functions)');
    console.log('----------------------------------------');
    for (const g of godFiles) {
      console.log(`  ${g.file}  (${g.loc} LOC, ${g.functions} fns)`);
    }
  } else {
    console.log('\nNo god files detected.');
  }

  // ---- Orphans ----
  console.log(`\nOrphan Nodes: ${orphans.length}`);
  if (orphans.length > 0) {
    for (const id of orphans.slice(0, 20)) {
      console.log(`  ${id}`);
    }
    if (orphans.length > 20) {
      console.log(`  ... and ${orphans.length - 20} more`);
    }
  }

  // ---- N+1 Hints ----
  console.log(`\nN+1 Hints: ${nPlusOne.length}`);
  if (nPlusOne.length > 0) {
    for (const n of nPlusOne.slice(0, 10)) {
      console.log(`  ${n.file}:${n.line}  ${n.detail}`);
    }
    if (nPlusOne.length > 10) {
      console.log(`  ... and ${nPlusOne.length - 10} more`);
    }
  }

  console.log('');
}
