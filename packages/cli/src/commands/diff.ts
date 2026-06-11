import { scan, diffGraphs } from '@appatlas/core';
import type { GraphDiff } from '@appatlas/core';
import { execFileSync } from 'node:child_process';
import { join, resolve, relative } from 'node:path';
import { realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { loadConfig } from '../config.js';

export interface DiffOptions {
  base: string;
  json?: boolean;
}

function sanitizeRef(ref: string): string {
  // Replace characters that are unsafe in directory names
  return ref.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function printDiff(d: GraphDiff): void {
  const s = d.summary;
  console.log(
    `AppAtlas diff summary: +${s.addedNodes} nodes, -${s.removedNodes} removed, ` +
    `~${s.changedNodes} changed, +${s.addedEdges} edges, -${s.removedEdges} edges, ` +
    `${s.breaking} breaking`,
  );
  console.log('');

  if (s.addedNodes > 0) {
    console.log(`Added (${s.addedNodes}):`);
    for (const n of d.addedNodes) {
      console.log(`  + [${n.type}] ${n.name} (${n.id})`);
    }
    console.log('');
  }

  if (s.removedNodes > 0) {
    console.log(`Removed (${s.removedNodes}):`);
    for (const n of d.removedNodes) {
      console.log(`  - [${n.type}] ${n.name} (${n.id})`);
    }
    console.log('');
  }

  if (s.changedNodes > 0) {
    console.log(`Changed (${s.changedNodes}):`);
    for (const c of d.changedNodes) {
      console.log(`  ~ [${c.after.type}] ${c.after.name} (${c.id}) — changed: ${c.changes.join(', ')}`);
    }
    console.log('');
  }

  if (s.addedEdges > 0) {
    console.log(`Added edges (${s.addedEdges}):`);
    for (const e of d.addedEdges) {
      console.log(`  + ${e.source} --[${e.relation}]--> ${e.target}`);
    }
    console.log('');
  }

  if (s.removedEdges > 0) {
    console.log(`Removed edges (${s.removedEdges}):`);
    for (const e of d.removedEdges) {
      console.log(`  - ${e.source} --[${e.relation}]--> ${e.target}`);
    }
    console.log('');
  }

  if (s.breaking > 0) {
    console.log(`Breaking API changes (${s.breaking}):`);
    for (const b of d.breaking) {
      console.log(`  ! [${b.kind}] ${b.name} — ${b.detail}`);
    }
    console.log('');
  }

  if (s.addedNodes === 0 && s.removedNodes === 0 && s.changedNodes === 0 &&
      s.addedEdges === 0 && s.removedEdges === 0 && s.breaking === 0) {
    console.log('No changes detected.');
  }
}

export async function runDiff(pathArg: string, opts: DiffOptions): Promise<void> {
  const root = resolve(pathArg ?? '.');

  if (!opts.base) {
    throw new Error('--base <ref> is required: provide a git branch, tag, or commit to compare against.');
  }

  // Verify this is a git repo and get the repo root (needed for worktree commands)
  let gitRoot: string;
  try {
    gitRoot = execFileSync('git', ['-C', root, 'rev-parse', '--show-toplevel'], { stdio: 'pipe' })
      .toString()
      .trim();
  } catch {
    throw new Error(`Not a git repository (or git not found): ${root}`);
  }

  // Compute the path of `root` relative to the git root, so we can mirror it
  // in the worktree (which checks out the full repo, not just a subdirectory).
  // Use realpathSync to resolve symlinks (macOS /var/folders -> /private/var/folders).
  const realRoot = realpathSync(root);
  const realGitRoot = realpathSync(gitRoot);
  const rootRelToGit = relative(realGitRoot, realRoot);

  const worktreeDir = join(tmpdir(), `appatlas-diff-${sanitizeRef(opts.base)}-${process.pid}`);

  try {
    // Create a detached worktree at the base ref (must run from git root)
    try {
      execFileSync('git', ['-C', gitRoot, 'worktree', 'add', '--detach', worktreeDir, opts.base], { stdio: 'pipe' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Could not check out "${opts.base}": ${msg.trim()}`);
    }

    const config = await loadConfig(root);
    const scanOpts = { include: config.include, exclude: config.exclude };

    // For the base scan, reconstruct the equivalent subpath within the worktree
    const baseRoot = rootRelToGit ? join(worktreeDir, rootRelToGit) : worktreeDir;

    const head = scan(root, scanOpts);
    const base = scan(baseRoot, scanOpts);
    const d = diffGraphs(base, head);

    if (opts.json) {
      process.stdout.write(JSON.stringify(d, null, 2) + '\n');
    } else {
      printDiff(d);
    }
  } finally {
    // Always clean up the worktree (use gitRoot so git finds the worktree registry)
    try {
      execFileSync('git', ['-C', gitRoot, 'worktree', 'remove', '--force', worktreeDir], { stdio: 'pipe' });
    } catch {
      // ignore cleanup errors
    }
    try {
      execFileSync('git', ['-C', gitRoot, 'worktree', 'prune'], { stdio: 'pipe' });
    } catch {
      // ignore prune errors
    }
  }
}
