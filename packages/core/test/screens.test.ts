import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { collectScreens } from '../src/screens.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/next-screens');

function run() {
  const project = createProject(root);
  return collectScreens(project, root);
}

describe('collectScreens – App Router', () => {
  it('discovers root screen /', () => {
    const screens = run();
    const screen = screens.find((s) => s.path === '/');
    expect(screen).toBeDefined();
    expect(screen?.file).toMatch(/app\/page\.tsx$/);
  });

  it('discovers /dashboard', () => {
    const screens = run();
    const screen = screens.find((s) => s.path === '/dashboard');
    expect(screen).toBeDefined();
  });

  it('discovers /projects/:id (dynamic segment)', () => {
    const screens = run();
    const screen = screens.find((s) => s.path === '/projects/:id');
    expect(screen).toBeDefined();
  });

  it('does NOT include app/api routes', () => {
    const screens = run();
    const apiScreen = screens.find((s) => s.path.startsWith('/api/'));
    expect(apiScreen).toBeUndefined();
  });
});

describe('collectScreens – Pages Router', () => {
  it('discovers /about', () => {
    const screens = run();
    const screen = screens.find((s) => s.path === '/about');
    expect(screen).toBeDefined();
    expect(screen?.file).toMatch(/pages\/about\.tsx$/);
  });

  it('does NOT include pages/api routes', () => {
    const screens = run();
    const apiScreen = screens.find((s) => s.path === '/x');
    // /x would come from pages/api/x.ts if not filtered — it must be absent
    // More precisely, pages/api/* should never appear
    const allPaths = screens.map((s) => s.path);
    // Make sure no screen comes from pages/api by checking the file field
    const apiFileScreen = screens.find((s) => s.file.includes('pages/api'));
    expect(apiFileScreen).toBeUndefined();
  });

  it('does NOT include _app', () => {
    const screens = run();
    const appScreen = screens.find((s) => s.file.includes('_app'));
    expect(appScreen).toBeUndefined();
  });
});

describe('collectScreens – output shape', () => {
  it('returns exactly 4 screens', () => {
    const screens = run();
    expect(screens).toHaveLength(4);
  });

  it('is sorted by path', () => {
    const screens = run();
    const paths = screens.map((s) => s.path);
    expect(paths).toEqual([...paths].sort());
  });

  it('has no duplicate paths', () => {
    const screens = run();
    const paths = screens.map((s) => s.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('each screen has a file (relative path) and path string', () => {
    const screens = run();
    for (const screen of screens) {
      expect(typeof screen.path).toBe('string');
      expect(typeof screen.file).toBe('string');
      expect(screen.path.startsWith('/')).toBe(true);
    }
  });
});
