import { type Project, SyntaxKind } from 'ts-morph';
import { relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode } from '../types.js';
import { nodeId } from '../ids.js';
import { collectDrizzleTables } from './drizzle-shared.js';

/**
 * Discovers Drizzle ORM table definitions from source files.
 *
 * Detects calls of the form:
 *   pgTable('name', {...})
 *   mysqlTable('name', {...})
 *   sqliteTable('name', {...})
 *
 * The callee may be a bare identifier or a namespaced import — we match on the
 * final identifier name (via endsWith) to handle both.
 */
export class DrizzleAdapter implements Adapter {
  name = 'drizzle';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];
    const seen = new Set<string>();

    // Collect all drizzle table var→name mappings using the shared helper.
    // We still need to walk source files for file/line metadata, so we build
    // a quick varName→(file,line) index from the project after the shared map.
    const tableVarToName = collectDrizzleTables(project);

    // Build a set of known table names to dedup by id
    for (const sourceFile of project.getSourceFiles()) {
      const filePath = sourceFile.getFilePath();
      const relFile = relative(this.root, filePath);

      for (const varDecl of sourceFile.getDescendantsOfKind(SyntaxKind.VariableDeclaration)) {
        const varName = varDecl.getName();
        const tableName = tableVarToName.get(varName);
        if (!tableName) continue;

        const id = nodeId('table', tableName);
        if (seen.has(id)) continue;
        seen.add(id);

        const line = varDecl.getStartLineNumber();

        nodes.push({
          id,
          type: 'table',
          name: tableName,
          file: relFile,
          line,
          meta: { orm: 'drizzle' },
        });
      }
    }

    return { nodes, edges: [] };
  }
}
