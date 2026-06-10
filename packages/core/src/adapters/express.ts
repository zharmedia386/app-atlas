import { type Project, SyntaxKind } from 'ts-morph';
import { relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode } from '../types.js';
import { nodeId } from '../ids.js';

const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'all']);

/**
 * Discovers Express route definitions: shorthand calls like
 * `app.get('/path', handler)` and `router.post('/path', handler)`.
 *
 * Guards against false positives (e.g. `map.get('key')`) by requiring
 * at least one function/arrow/identifier argument after the path string.
 */
export class ExpressAdapter implements Adapter {
  name = 'express';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];

    for (const sourceFile of project.getSourceFiles()) {
      for (const call of sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expr = call.getExpression();
        if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;

        const methodName = expr.getName().toLowerCase();
        if (!HTTP_METHODS.has(methodName)) continue;

        const args = call.getArguments();
        if (args.length < 2) continue;

        // First arg must be a string literal (the route path)
        const pathArg = args[0].asKind(SyntaxKind.StringLiteral);
        if (!pathArg) continue;

        // At least one subsequent arg must be a function expression, arrow function, or identifier
        // This guards against false positives like map.get('key') or obj.delete('prop')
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

        // Extract handler text from the last argument
        const lastArg = args[args.length - 1];
        const lastArgKind = lastArg.getKind();
        let handlerText: string;
        if (lastArgKind === SyntaxKind.Identifier) {
          handlerText = lastArg.getText();
        } else {
          // inline function/arrow — truncate to first 40 chars
          const raw = lastArg.getText().replace(/\s+/g, ' ').trim();
          handlerText = raw.length > 40 ? raw.slice(0, 40) : raw;
          if (raw.length > 40) handlerText = raw.slice(0, 37) + '...';
        }

        nodes.push({
          id: nodeId('route', routeName),
          type: 'route',
          name: routeName,
          file: relative(this.root, sourceFile.getFilePath()),
          line: call.getStartLineNumber(),
          meta: {
            method: verb,
            path,
            handler: handlerText,
            framework: 'express',
          },
        });
      }
    }

    return { nodes, edges: [] };
  }
}
