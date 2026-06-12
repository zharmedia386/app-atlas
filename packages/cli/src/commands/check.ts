import { scan, resolveArchConfig, ARCH_PRESETS, PRESET_DESCRIPTIONS } from '@appatlas/core';
import { resolve } from 'node:path';
import { loadConfig } from '../config.js';
import type { ArchConfigInput } from '@appatlas/core';

export async function runCheck(pathArg: string, opts: { preset?: string } = {}): Promise<number> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);

  // Merge: start from config architecture (if any), then override/set preset from flag
  let archInput: ArchConfigInput | undefined = config.architecture;

  if (opts.preset) {
    // Validate the preset name early so we can give a clear error
    if (!ARCH_PRESETS[opts.preset]) {
      const available = Object.keys(ARCH_PRESETS).join(', ');
      console.error(
        `Error: Unknown preset "${opts.preset}". Available presets: ${available}`,
      );
      return 1;
    }
    // Override or create the arch config with the CLI-supplied preset
    archInput = { ...(archInput ?? {}), preset: opts.preset };
  }

  if (!archInput) {
    console.log('No architecture rules configured (set `architecture` in appatlas.config or use --preset <name>)');
    console.log(`Available presets: ${Object.keys(ARCH_PRESETS).join(', ')}`);
    return 0;
  }

  // resolveArchConfig is called inside scan() already, but we validate early
  // here to produce a user-friendly error message
  let resolvedArch;
  try {
    resolvedArch = resolveArchConfig(archInput);
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    return 1;
  }

  const graph = scan(root, {
    include: config.include,
    exclude: config.exclude,
    generatedAt: new Date().toISOString(),
    architecture: archInput,
  });

  const violations = graph.violations ?? [];

  for (const v of violations) {
    const detail = v.message ?? v.rule;
    console.log(`✗ ${v.from} → ${v.to}  [${v.fromLayer} → ${v.toLayer}] ${detail}`);
  }

  console.log(`\n${violations.length} violation(s)`);

  return violations.length > 0 ? 1 : 0;
}

export function runPresets(): void {
  console.log('Available architecture presets:\n');
  for (const [name, description] of Object.entries(PRESET_DESCRIPTIONS)) {
    console.log(`  ${name.padEnd(12)} ${description}`);
  }
  console.log(`\nUsage in config:  architecture: { preset: 'clean' }`);
  console.log(`Usage in CLI:     appatlas check . --preset layered`);
  console.log(`\nPreset layer globs can be overridden per-project — see docs for details.`);
}
