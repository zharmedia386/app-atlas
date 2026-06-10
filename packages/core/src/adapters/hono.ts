import { type Project, SyntaxKind } from 'ts-morph';
import { relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode } from '../types.js';
import { nodeId } from '../ids.js';

// NOTE: `.on(method, path, handler)` is intentionally excluded — its first arg is
// the HTTP method, not the path, so it can't be parsed by the shorthand logic below.
const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'all']);

/**
 * Discovers Hono route definitions: shorthand calls like
 * `app.get('/path', (c) => ...)` where `app` is declared as `new Hono()`.
 *
 * Only emits route nodes for identifiers that are provably Hono instances,
 * preventing false positives from other objects with matching method names.
 */
export class HonoAdapter implements Adapter {
  name = 'hono';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];

    for (const sourceFile of project.getSourceFiles()) {
      // Collect all identifier names declared as `new Hono(...)` in this file
      const honoVars = new Set<string>();

      for (const varDecl of sourceFile.getDescendantsOfKind(SyntaxKind.VariableDeclaration)) {
        const initializer = varDecl.getInitializer()?.asKind(SyntaxKind.NewExpression);
        if (!initializer) continue;
        if (initializer.getExpression().getText() !== 'Hono') continue;
        honoVars.add(varDecl.getName());
      }

      if (honoVars.size === 0) continue;

      for (const call of sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expr = call.getExpression();
        if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;

        const methodName = expr.getName().toLowerCase();
        if (!HTTP_METHODS.has(methodName)) continue;

        // Object must be a known Hono instance
        const objectText = expr.getExpression().getText();
        if (!honoVars.has(objectText)) continue;

        const args = call.getArguments();
        if (args.length < 2) continue;

        // First arg must be a string literal (the route path)
        const pathArg = args[0].asKind(SyntaxKind.StringLiteral);
        if (!pathArg) continue;

        // At least one subsequent arg must be a function, arrow function, or identifier
        const hasHandlerArg = args.slice(1).some((arg) => {
          const kind = arg.getKind();
          return (
            kind === SyntaxKind.ArrowFunction ||
            kind === SyntaxKind.FunctionExpression ||
            kind === SyntaxKind.Identifier
          );
        });
        if (!hasHandlerArg) continue;

        const path = pathArg.getLiteralValue();
        const verb = methodName === 'all' ? 'ALL' : methodName.toUpperCase();
        const routeName = `${verb} ${path}`;

        nodes.push({
          id: nodeId('route', routeName),
          type: 'route',
          name: routeName,
          file: relative(this.root, sourceFile.getFilePath()),
          line: call.getStartLineNumber(),
          meta: {
            method: verb,
            path,
            framework: 'hono',
          },
        });
      }
    }

    return { nodes, edges: [] };
  }
}
