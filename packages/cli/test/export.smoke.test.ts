import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync, rmSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { runExport } from '../src/commands/export.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = join(here, '../../core/test/fixtures/nest-basic');

// Use a dedicated temp directory as a self-contained project root with a pre-built
// graph.json, so this test never touches the shared fixture's .appatlas folder.
let projectDir: string;
let tmpDir: string;

beforeAll(async () => {
  // Build an isolated project dir with a copy of the fixture source + a pre-scanned
  // graph so we don't race with scan.smoke.test.ts's afterAll cleanup.
  const { runScan } = await import('../src/commands/scan.js');

  projectDir = mkdtempSync(join(tmpdir(), 'appatlas-export-project-'));
  // runScan only needs the root dir to contain TypeScript sources; we can point it
  // at the real fixture directory — but we want the output written to our temp dir.
  // Easiest: just copy the graph.json from a fresh scan of the fixture into our
  // project dir's .appatlas folder directly, or scan a tmp copy. For simplicity,
  // scan the real fixture and immediately copy the result into projectDir.
  await runScan(fixture);
  const graphSrc = join(fixture, '.appatlas', 'graph.json');
  mkdirSync(join(projectDir, '.appatlas'), { recursive: true });
  copyFileSync(graphSrc, join(projectDir, '.appatlas', 'graph.json'));
  // Clean up the shared fixture output immediately so other tests aren't affected
  rmSync(join(fixture, '.appatlas'), { recursive: true, force: true });
});

afterAll(() => {
  if (projectDir && existsSync(projectDir)) {
    rmSync(projectDir, { recursive: true, force: true });
  }
  if (tmpDir && existsSync(tmpDir)) {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe('runExport', () => {
  it('exports mermaid to a file', async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'appatlas-test-'));
    const outFile = join(tmpDir, 'out.mmd');

    await runExport('mermaid', projectDir, { out: outFile });

    const content = readFileSync(outFile, 'utf8');
    expect(content.startsWith('flowchart LR\n')).toBe(true);
    expect(content).toContain('-->|');
    expect(content).toContain('classDef ');
  });

  it('exports json to a file', async () => {
    const outFile = join(tmpDir, 'out.json');

    await runExport('json', projectDir, { out: outFile });

    const content = readFileSync(outFile, 'utf8');
    const graph = JSON.parse(content);
    expect(graph.version).toBe('0.10.0');
    expect(Array.isArray(graph.nodes)).toBe(true);
    expect(graph.nodes.length).toBeGreaterThan(0);
  });

  it('throws for unknown format', async () => {
    await expect(runExport('xml', projectDir, {})).rejects.toThrow(/unsupported format/i);
  });

  it('throws when graph.json is missing', async () => {
    const noScanDir = mkdtempSync(join(tmpdir(), 'appatlas-no-scan-'));
    try {
      await expect(runExport('mermaid', noScanDir, {})).rejects.toThrow(/run.*scan/i);
    } finally {
      rmSync(noScanDir, { recursive: true, force: true });
    }
  });
});
