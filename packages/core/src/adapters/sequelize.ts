import { type Project, SyntaxKind } from 'ts-morph';
import { relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode } from '../types.js';
import { nodeId } from '../ids.js';

export class SequelizeAdapter implements Adapter {
  name = 'sequelize';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];

    for (const sourceFile of project.getSourceFiles()) {
      for (const cls of sourceFile.getClasses()) {
        const dec = cls.getDecorator('Table');
        if (!dec) continue;

        // Resolve the table name: prefer tableName from @Table({ tableName: '...' })
        let tableName: string = cls.getName() ?? '';

        const args = dec.getArguments();
        if (args.length > 0) {
          const firstArg = args[0];
          if (firstArg.isKind(SyntaxKind.ObjectLiteralExpression)) {
            const prop = firstArg.getProperty('tableName');
            if (prop && prop.isKind(SyntaxKind.PropertyAssignment)) {
              const lit = prop.getInitializer()?.asKind(SyntaxKind.StringLiteral);
              if (lit) tableName = lit.getLiteralValue();
            }
          }
        }

        if (!tableName) continue;

        const filePath = sourceFile.getFilePath();
        const file = relative(this.root, filePath);
        // Line of the class declaration (1-based)
        const line = cls.getStartLineNumber();

        nodes.push({
          id: nodeId('table', tableName),
          type: 'table',
          name: tableName,
          file,
          line,
          meta: { orm: 'sequelize' },
        });
      }
    }

    return { nodes, edges: [] };
  }
}
