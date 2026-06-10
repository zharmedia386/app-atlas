import { type Project, type ClassDeclaration, type Decorator, SyntaxKind } from 'ts-morph';
import { relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';

const HTTP_DECORATORS: Record<string, string> = {
  Get: 'GET', Post: 'POST', Put: 'PUT', Patch: 'PATCH', Delete: 'DELETE',
};

export class NestAdapter implements Adapter {
  name = 'nest';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];
    const classNodeId = new Map<string, string>(); // class name -> node id
    const injectables: { cls: ClassDeclaration; id: string }[] = [];

    const classes = project.getSourceFiles().flatMap((f) => f.getClasses());

    for (const cls of classes) {
      const name = cls.getName();
      if (!name) continue;
      const controllerDec = cls.getDecorator('Controller');
      if (controllerDec) {
        const id = nodeId('controller', name);
        this.collectController(cls, controllerDec, id, name, nodes, edges);
        classNodeId.set(name, id);
        injectables.push({ cls, id });
      } else if (cls.getDecorator('Injectable')) {
        const id = nodeId('service', name);
        nodes.push({
          id, type: 'service', name,
          file: this.rel(cls.getSourceFile().getFilePath()),
          line: cls.getStartLineNumber(),
        });
        classNodeId.set(name, id);
        injectables.push({ cls, id });
      }
    }

    for (const { cls, id } of injectables) {
      const ctor = cls.getConstructors()[0];
      if (!ctor) continue;
      for (const param of ctor.getParameters()) {
        const typeName = param.getType().getSymbol()?.getName() ?? param.getTypeNode()?.getText();
        if (!typeName) continue;
        const target = classNodeId.get(typeName);
        if (!target || target === id) continue;
        edges.push({ id: edgeId('dependsOn', id, target), source: id, target, relation: 'dependsOn' });
      }
    }

    return { nodes, edges };
  }

  private collectController(
    cls: ClassDeclaration,
    controllerDec: Decorator,
    ctrlId: string,
    name: string,
    nodes: GraphNode[],
    edges: GraphEdge[],
  ): void {
    nodes.push({
      id: ctrlId, type: 'controller', name,
      file: this.rel(cls.getSourceFile().getFilePath()),
      line: cls.getStartLineNumber(),
    });

    const prefix = decoratorStringArg(controllerDec) ?? '';
    for (const method of cls.getMethods()) {
      for (const dec of method.getDecorators()) {
        const verb = HTTP_DECORATORS[dec.getName()];
        if (!verb) continue;
        const sub = decoratorStringArg(dec) ?? '';
        const path = joinPath(prefix, sub);
        const routeName = `${verb} ${path}`;
        const routeId = nodeId('route', routeName);
        nodes.push({
          id: routeId, type: 'route', name: routeName,
          file: this.rel(method.getSourceFile().getFilePath()),
          line: method.getStartLineNumber(),
          meta: { method: verb, path, handler: `${name}.${method.getName()}` },
        });
        edges.push({
          id: edgeId('routesTo', routeId, ctrlId),
          source: routeId, target: ctrlId, relation: 'routesTo',
        });
      }
    }
  }

  private rel(filePath: string): string {
    return relative(this.root, filePath);
  }
}

function decoratorStringArg(dec: Decorator): string | undefined {
  const arg = dec.getArguments()[0];
  return arg?.asKind(SyntaxKind.StringLiteral)?.getLiteralValue();
}

function joinPath(prefix: string, sub: string): string {
  const a = prefix.replace(/^\/|\/$/g, '');
  const b = sub.replace(/^\/|\/$/g, '');
  const joined = [a, b].filter(Boolean).join('/');
  return '/' + joined;
}
