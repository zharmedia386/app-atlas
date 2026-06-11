import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Reads all Prisma model names from the `prisma/` directory (supports both
 * single-file schema.prisma and multi-file folder schemas).
 *
 * Returns a Map from lowercased model name → original name.
 * e.g.  "user" → "User",  "project" → "Project"
 */
export function readPrismaModels(root: string): Map<string, string> {
  const out = new Map<string, string>();
  const prismaDir = join(root, 'prisma');
  if (!existsSync(prismaDir)) return out;
  for (const file of prismaFiles(prismaDir)) {
    const text = readFileSync(file, 'utf8');
    const re = /^\s*model\s+(\w+)\s*\{/gm;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) out.set(m[1].toLowerCase(), m[1]);
  }
  return out;
}

function prismaFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.prisma'))
    .map((entry) => join(entry.parentPath, entry.name));
}
