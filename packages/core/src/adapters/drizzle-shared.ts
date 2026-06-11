import { type Project, SyntaxKind } from 'ts-morph';

const DRIZZLE_TABLE_FNS = new Set(['pgTable', 'mysqlTable', 'sqliteTable']);

/**
 * Scans all source files in the project and builds a map of
 * variable name → table string name for every Drizzle table declaration.
 *
 * e.g.  `const users = pgTable('users', {...})`  →  Map { 'users' → 'users' }
 * e.g.  `const postsTable = pgTable('posts', {...})`  →  Map { 'postsTable' → 'posts' }
 */
export function collectDrizzleTables(project: Project): Map<string, string> {
  const tableVarToName = new Map<string, string>();

  for (const sf of project.getSourceFiles()) {
    for (const varDecl of sf.getDescendantsOfKind(SyntaxKind.VariableDeclaration)) {
      const initializer = varDecl.getInitializer();
      if (!initializer) continue;
      if (!initializer.isKind(SyntaxKind.CallExpression)) continue;

      const call = initializer.asKindOrThrow(SyntaxKind.CallExpression);
      const calleeName = call.getExpression().getText();

      const isTableFn =
        DRIZZLE_TABLE_FNS.has(calleeName) ||
        [...DRIZZLE_TABLE_FNS].some((fn) => calleeName.endsWith(`.${fn}`));

      if (!isTableFn) continue;

      // First argument must be a string literal
      const firstArg = call.getArguments()[0]?.asKind(SyntaxKind.StringLiteral);
      if (!firstArg) continue;

      const tableName = firstArg.getLiteralValue();
      const varName = varDecl.getName();
      tableVarToName.set(varName, tableName);
    }
  }

  return tableVarToName;
}
