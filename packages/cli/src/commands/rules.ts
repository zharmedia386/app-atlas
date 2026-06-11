import { scan, toAgentContext } from '@appatlas/core';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { loadConfig } from '../config.js';

const BEGIN_MARKER = '<!-- BEGIN APPATLAS -->';
const END_MARKER = '<!-- END APPATLAS -->';
const BLOCK_RE = /<!-- BEGIN APPATLAS -->[\s\S]*?<!-- END APPATLAS -->/;

export interface RulesOptions {
  target?: string;
}

type TargetKey = 'claude' | 'cursor' | 'copilot' | 'windsurf' | 'agents';

const TARGET_FILES: Record<TargetKey, string> = {
  claude: 'CLAUDE.md',
  cursor: '.cursor/rules/appatlas.mdc',
  copilot: '.github/copilot-instructions.md',
  windsurf: '.windsurf/rules/appatlas.md',
  agents: 'AGENTS.md',
};

function wrapBlock(md: string): string {
  return `${BEGIN_MARKER}\n${md}\n${END_MARKER}`;
}

function writeTarget(destFile: string, block: string): void {
  mkdirSync(dirname(destFile), { recursive: true });

  if (existsSync(destFile)) {
    const existing = readFileSync(destFile, 'utf8');
    if (BLOCK_RE.test(existing)) {
      // Replace the existing block in-place
      writeFileSync(destFile, existing.replace(BLOCK_RE, block), 'utf8');
      return;
    }
    // Append the block
    const sep = existing.endsWith('\n') ? '' : '\n';
    writeFileSync(destFile, `${existing}${sep}\n${block}\n`, 'utf8');
  } else {
    writeFileSync(destFile, `${block}\n`, 'utf8');
  }
}

export async function runRules(
  pathArg: string = '.',
  opts: RulesOptions = {},
): Promise<void> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);
  const graph = scan(root, {
    include: config.include,
    exclude: config.exclude,
    generatedAt: new Date().toISOString(),
  });

  const md = toAgentContext(graph);
  const block = wrapBlock(md);
  const targetArg = opts.target ?? 'all';

  const keys: TargetKey[] =
    targetArg === 'all'
      ? (Object.keys(TARGET_FILES) as TargetKey[])
      : [targetArg as TargetKey];

  for (const key of keys) {
    const relFile = TARGET_FILES[key];
    if (!relFile) {
      console.error(`Unknown target: ${key}. Valid targets: ${Object.keys(TARGET_FILES).join(', ')}, all`);
      continue;
    }
    const destFile = join(root, relFile);
    writeTarget(destFile, block);
    console.log(`AppAtlas rules → ${destFile}`);
  }
}
