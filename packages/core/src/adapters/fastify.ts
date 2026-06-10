import { type Project, SyntaxKind } from 'ts-morph';
import { relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode } from '../types.js';
import { nodeId } from '../ids.js';

/**
 * Discovers Fastify route definitions using the object-config form:
 * `fastify.route({ method: 'GET', url: '/path', handler })`.
 *
 * Handles both a single method string and an array of method strings.
 * Skips calls where method or url are not statically resolvable.
 *
 * Deliberately does NOT handle shorthand calls like `fastify.get('/path', handler)`
 * — those share the same AST shape as Express routes and are covered by ExpressAdapter.
 */
export class FastifyAdapter implements Adapter {
  name = 'fastify';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];

    for (const sourceFile of project.getSourceFiles()) {
      for (const call of sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expr = call.getExpression();
        if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;
        if (expr.getName() !== 'route') continue;

        const args = call.getArguments();
        if (args.length < 1) continue;

        // The first argument must be an object literal
        const configArg = args[0].asKind(SyntaxKind.ObjectLiteralExpression);
        if (!configArg) continue;

        // Extract `url` property (string literal)
        const urlProp = configArg
          .getProperties()
          .find((p) => p.isKind(SyntaxKind.PropertyAssignment) && p.getName() === 'url');
        if (!urlProp || !urlProp.isKind(SyntaxKind.PropertyAssignment)) continue;
        const urlValue = urlProp.getInitializer()?.asKind(SyntaxKind.StringLiteral)?.getLiteralValue();
        if (!urlValue) continue;

        // Extract `method` property — may be a string literal or an array of string literals
        const methodProp = configArg
          .getProperties()
          .find((p) => p.isKind(SyntaxKind.PropertyAssignment) && p.getName() === 'method');
        if (!methodProp || !methodProp.isKind(SyntaxKind.PropertyAssignment)) continue;

        const methodInit = methodProp.getInitializer();
        if (!methodInit) continue;

        const methods: string[] = [];

        if (methodInit.isKind(SyntaxKind.StringLiteral)) {
          methods.push(methodInit.getLiteralValue().toUpperCase());
        } else if (methodInit.isKind(SyntaxKind.ArrayLiteralExpression)) {
          for (const el of methodInit.getElements()) {
            const lit = el.asKind(SyntaxKind.StringLiteral);
            if (lit) methods.push(lit.getLiteralValue().toUpperCase());
          }
        }

        if (methods.length === 0) continue;

        for (const verb of methods) {
          const routeName = `${verb} ${urlValue}`;
          nodes.push({
            id: nodeId('route', routeName),
            type: 'route',
            name: routeName,
            file: relative(this.root, sourceFile.getFilePath()),
            line: call.getStartLineNumber(),
            meta: {
              method: verb,
              path: urlValue,
              framework: 'fastify',
            },
          });
        }
      }
    }

    return { nodes, edges: [] };
  }
}
