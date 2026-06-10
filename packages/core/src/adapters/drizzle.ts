import { type Project, SyntaxKind } from 'ts-morph';
import { relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode } from '../types.js';
import { nodeId } from '../ids.js';

const DRIZZLE_TABLE_FNS = new Set(['pgTable', 'mysqlTable', 'sqliteTable']);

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

    for (const sourceFile of project.getSourceFiles()) {
      const filePath = sourceFile.getFilePath();
      const relFile = relative(this.root, filePath);

      for (const call of sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        // Resolve the callee text — handles bare identifier and namespaced forms
        const calleeName = call.getExpression().getText();

        // Match bare name or namespace.pgTable style
        const isMatcher = DRIZZLE_TABLE_FNS.has(calleeName) ||
          [...DRIZZLE_TABLE_FNS].some((fn) => calleeName.endsWith(`.${fn}`));

        if (!isMatcher) continue;

        // First argument must be a string literal — that is the table name
        const firstArg = call.getArguments()[0]?.asKind(SyntaxKind.StringLiteral);
        if (!firstArg) continue;

        const tableName = firstArg.getLiteralValue();
        const id = nodeId('table', tableName);

        // Dedup by id
        if (seen.has(id)) continue;
        seen.add(id);

        const line = call.getStartLineNumber();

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
