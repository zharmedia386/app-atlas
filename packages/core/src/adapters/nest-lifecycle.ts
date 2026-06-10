import { type Project, type ClassDeclaration, type Decorator } from 'ts-morph';
import { relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode, GraphEdge, NodeType } from '../types.js';
import { nodeId, edgeId } from '../ids.js';
import { consumerNodeId } from './util.js';

/**
 * Discovers NestJS lifecycle classes and their usage on controllers:
 * - implements CanActivate        → guard node
 * - implements NestInterceptor    → interceptor node
 * - implements PipeTransform      → pipe node
 * - implements NestMiddleware     → middleware node
 * - @UseGuards / @UseInterceptors / @UsePipes on controller class or methods
 *   → uses edge from controller node to lifecycle node
 */
export class NestLifecycleAdapter implements Adapter {
  name = 'nest-lifecycle';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];
    const seenNode = new Set<string>();
    const seenEdge = new Set<string>();

    // Map interface base name → lifecycle node type
    const interfaceTypeMap: Record<string, NodeType> = {
      CanActivate: 'guard',
      NestInterceptor: 'interceptor',
      PipeTransform: 'pipe',
      NestMiddleware: 'middleware',
    };

    // Map decorator name → lifecycle node type
    const decoratorTypeMap: Record<string, NodeType> = {
      UseGuards: 'guard',
      UseInterceptors: 'interceptor',
      UsePipes: 'pipe',
    };

    const ensureLifecycleNode = (type: NodeType, name: string, cls?: ClassDeclaration): string => {
      const id = nodeId(type, name);
      if (!seenNode.has(id)) {
        seenNode.add(id);
        const node: GraphNode = { id, type, name };
        if (cls) {
          node.file = relative(this.root, cls.getSourceFile().getFilePath());
          node.line = cls.getStartLineNumber();
        }
        nodes.push(node);
      }
      return id;
    };

    const addUsesEdgesFromDecorator = (dec: Decorator, type: NodeType, consumerId: string) => {
      for (const arg of dec.getArguments()) {
        const argName = arg.getText().trim();
        // Skip string literals — only plain identifiers are class references
        if (argName.startsWith("'") || argName.startsWith('"') || argName.startsWith('`')) continue;
        const targetId = ensureLifecycleNode(type, argName);
        const eid = edgeId('uses', consumerId, targetId);
        if (!seenEdge.has(eid)) {
          seenEdge.add(eid);
          edges.push({ id: eid, source: consumerId, target: targetId, relation: 'uses' });
        }
      }
    };

    for (const cls of project.getSourceFiles().flatMap((f) => f.getClasses())) {
      const className = cls.getName();
      if (!className) continue;

      // Detect lifecycle class definitions via implemented interfaces
      for (const heritage of cls.getImplements()) {
        // Strip generic parameters to get the base interface name (e.g. PipeTransform<string> → PipeTransform)
        const baseName = heritage.getText().replace(/<.*>/, '').trim();
        const type = interfaceTypeMap[baseName];
        if (type) {
          ensureLifecycleNode(type, className, cls);
        }
      }

      // Detect usage via @UseGuards / @UseInterceptors / @UsePipes on controller classes
      const consumerId = consumerNodeId(cls);
      if (!consumerId) continue;

      // Class-level decorators
      for (const [decoratorName, type] of Object.entries(decoratorTypeMap)) {
        const dec = cls.getDecorator(decoratorName);
        if (dec) addUsesEdgesFromDecorator(dec, type, consumerId);
      }

      // Method-level decorators
      for (const method of cls.getMethods()) {
        for (const [decoratorName, type] of Object.entries(decoratorTypeMap)) {
          const dec = method.getDecorator(decoratorName);
          if (dec) addUsesEdgesFromDecorator(dec, type, consumerId);
        }
      }
    }

    return { nodes, edges };
  }
}
