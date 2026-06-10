import { Project } from 'ts-morph';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export interface ScannerOptions {
  include?: string[];
  exclude?: string[];
}

const DEFAULT_INCLUDE = ['src/**/*.ts'];
const DEFAULT_EXCLUDE = ['**/node_modules/**', '**/dist/**', '**/*.d.ts'];

export function createProject(root: string, options: ScannerOptions = {}): Project {
  const tsConfigFilePath = join(root, 'tsconfig.json');
  const useTsConfig = existsSync(tsConfigFilePath);

  const project = new Project({
    ...(useTsConfig ? { tsConfigFilePath } : {}),
    skipAddingFilesFromTsConfig: !useTsConfig,
    compilerOptions: { allowJs: false },
  });

  if (!useTsConfig) {
    const include = (options.include ?? DEFAULT_INCLUDE).map((g) => join(root, g));
    project.addSourceFilesAtPaths(include);
  }

  const exclude = options.exclude ?? DEFAULT_EXCLUDE;
  for (const sf of project.getSourceFiles()) {
    const p = sf.getFilePath();
    if (exclude.some((g) => matchGlobSuffix(p, g))) project.removeSourceFile(sf);
  }
  return project;
}

function matchGlobSuffix(filePath: string, glob: string): boolean {
  // filename extension pattern (e.g. **/*.d.ts) — match by extension, since the
  // segment-substring check below can never match a trailing extension
  const extMatch = glob.match(/\*\.([\w.]+)$/);
  if (extMatch) return filePath.endsWith('.' + extMatch[1]);
  const needle = glob.replace(/\*\*/g, '').replace(/\*/g, '').replace(/\/\//g, '/');
  return needle.length > 1 && filePath.includes(needle.replace(/\/$/, ''));
}
