import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
} from 'node:fs';
import { join } from 'node:path';
import type { InsightLayer, StoredInsight } from '@appatlas/core';

/**
 * Absolute path to the insights directory: `<root>/<outDir>/insights`.
 */
export function insightsDir(root: string, outDir: string): string {
  return join(root, outDir, 'insights');
}

/**
 * Persist an insight for the given layer.
 * Creates the insights directory if it does not exist.
 * Overwrites any existing insight for the same layer.
 * Returns the stored insight object.
 */
export function saveInsight<T = unknown>(
  root: string,
  outDir: string,
  layer: InsightLayer,
  data: T,
  hash: string,
): StoredInsight<T> {
  const dir = insightsDir(root, outDir);
  mkdirSync(dir, { recursive: true });

  const stored: StoredInsight<T> = {
    layer,
    version: 1,
    graphHash: hash,
    generatedAt: new Date().toISOString(),
    data,
  };

  writeFileSync(join(dir, `${layer}.json`), JSON.stringify(stored, null, 2), 'utf8');
  return stored;
}

/**
 * Read the stored insight for a given layer.
 * Returns `null` if no insight has been saved for that layer yet.
 */
export function readInsight(
  root: string,
  outDir: string,
  layer: InsightLayer,
): StoredInsight | null {
  const file = join(insightsDir(root, outDir), `${layer}.json`);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as StoredInsight;
  } catch {
    return null;
  }
}

/**
 * Read all stored insights from the insights directory.
 * Returns an empty array if the directory does not exist.
 */
export function readAllInsights(root: string, outDir: string): StoredInsight[] {
  const dir = insightsDir(root, outDir);
  if (!existsSync(dir)) return [];

  const results: StoredInsight[] = [];
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }

  for (const entry of entries) {
    if (!entry.endsWith('.json')) continue;
    const file = join(dir, entry);
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as StoredInsight;
      results.push(parsed);
    } catch {
      // skip malformed files silently
    }
  }
  return results;
}
