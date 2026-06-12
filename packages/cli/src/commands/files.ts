import { scan } from '@appatlas/core';
import { resolve } from 'node:path';
import { loadConfig } from '../config.js';

export async function runFiles(pathArg: string): Promise<void> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);
  const graph = scan(root, {
    include: config.include,
    exclude: config.exclude,
    generatedAt: new Date().toISOString(),
  });

  const files = graph.files;
  if (!files) {
    console.error('File graph unavailable.');
    process.exit(1);
  }

  const { nodes, edges, cycles } = files;

  console.log('\n=== AppAtlas File Dependencies ===\n');
  console.log(`  Files  : ${nodes.length}`);
  console.log(`  Imports: ${edges.length}`);

  // ---- Circular dependencies ----
  console.log(`\nCircular Dependencies: ${cycles.length}`);
  if (cycles.length > 0) {
    for (const cycle of cycles) {
      // Print as: a.ts → b.ts → a.ts
      const display = [...cycle, cycle[0]].join(' → ');
      console.log(`  ${display}`);
    }
  } else {
    console.log('  None detected.');
  }

  // ---- Top 5 most-imported files (highest in-degree) ----
  const inDegree = new Map<string, number>();
  for (const node of nodes) inDegree.set(node.id, 0);
  for (const edge of edges) {
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  const ranked = [...inDegree.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5);

  console.log('\nTop 5 Most-Imported Files');
  console.log('-------------------------');
  if (ranked.length === 0 || ranked[0][1] === 0) {
    console.log('  No imports detected.');
  } else {
    for (const [id, count] of ranked) {
      if (count === 0) break;
      console.log(`  [${String(count).padStart(3)}]  ${id}`);
    }
  }

  console.log('');
}
