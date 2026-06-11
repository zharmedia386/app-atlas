import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { runDiff } from '../src/commands/diff.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function initGitRepo(dir: string): void {
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  };
  execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'pipe', env });
  execFileSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=Test', 'commit', '--allow-empty', '-m', 'init'], { cwd: dir, stdio: 'pipe', env });
}

function gitAdd(dir: string, file: string): void {
  execFileSync('git', ['add', file], { cwd: dir, stdio: 'pipe' });
}

function gitCommit(dir: string, message: string): void {
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  };
  execFileSync(
    'git',
    ['-c', 'user.email=test@example.com', '-c', 'user.name=Test', 'commit', '-m', message],
    { cwd: dir, stdio: 'pipe', env },
  );
}

// A minimal NestJS controller fixture that appatlas can parse
const CONTROLLER_V1 = `
import { Controller, Get } from '@nestjs/common';

@Controller('users')
export class UsersController {
  @Get()
  findAll() { return []; }
}
`.trimStart();

const CONTROLLER_V2 = `
import { Controller, Get, Post } from '@nestjs/common';

@Controller('users')
export class UsersController {
  @Get()
  findAll() { return []; }

  @Post()
  create() { return {}; }
}
`.trimStart();

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

let tmpRepo: string | null = null;

afterAll(() => {
  if (tmpRepo && existsSync(tmpRepo)) {
    rmSync(tmpRepo, { recursive: true, force: true });
  }
});

describe('runDiff', () => {
  it('throws a clear error when --base points to a non-existent ref', async () => {
    // Create a minimal git repo with a commit so rev-parse succeeds but the ref doesn't exist
    tmpRepo = mkdtempSync(join(tmpdir(), 'appatlas-diff-test-'));
    mkdirSync(join(tmpRepo, 'src'), { recursive: true });
    writeFileSync(join(tmpRepo, 'src', 'users.controller.ts'), CONTROLLER_V1, 'utf8');
    initGitRepo(tmpRepo);
    gitAdd(tmpRepo, 'src/users.controller.ts');
    gitCommit(tmpRepo, 'feat: initial controller');

    await expect(
      runDiff(tmpRepo, { base: 'non-existent-branch-xyz-12345' }),
    ).rejects.toThrow(/could not check out/i);
  });

  it('throws a clear error when the path is not a git repo', async () => {
    const notARepo = mkdtempSync(join(tmpdir(), 'appatlas-not-git-'));
    try {
      await expect(runDiff(notARepo, { base: 'HEAD' })).rejects.toThrow(/not a git repository/i);
    } finally {
      rmSync(notARepo, { recursive: true, force: true });
    }
  });

  it('reports an added route when a new route is introduced since HEAD', async () => {
    // Fresh repo for this test
    const repo = mkdtempSync(join(tmpdir(), 'appatlas-diff-added-'));
    try {
      mkdirSync(join(repo, 'src'), { recursive: true });

      // Commit V1 (one route: GET /users)
      writeFileSync(join(repo, 'src', 'users.controller.ts'), CONTROLLER_V1, 'utf8');
      initGitRepo(repo);
      gitAdd(repo, 'src/users.controller.ts');
      gitCommit(repo, 'feat: initial controller');

      // Now update the working tree to V2 (adds POST /users) — but do NOT commit
      writeFileSync(join(repo, 'src', 'users.controller.ts'), CONTROLLER_V2, 'utf8');

      // Capture stdout to verify output
      const written: string[] = [];
      const origWrite = process.stdout.write.bind(process.stdout);
      const origLog = console.log.bind(console);
      const logs: string[] = [];

      // Monkey-patch console.log to capture text output
      console.log = (...args: unknown[]) => { logs.push(args.join(' ')); };

      try {
        await runDiff(repo, { base: 'HEAD' });
      } finally {
        console.log = origLog;
      }

      const output = logs.join('\n');
      // The diff should report the new POST /users route as added
      expect(output).toMatch(/added/i);
      expect(output).toMatch(/POST.*users|users.*POST/i);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
