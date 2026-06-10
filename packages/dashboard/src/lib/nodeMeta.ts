import { Route, Boxes, Cog, Database, type LucideIcon } from 'lucide-react';
import type { NodeType, EdgeType } from '../types';

export interface NodeKind {
  label: string;
  color: string;
  Icon: LucideIcon;
}

export const NODE_KIND: Record<NodeType, NodeKind> = {
  route: { label: 'ROUTE', color: '#2dd4bf', Icon: Route },
  controller: { label: 'CONTROLLER', color: '#a78bfa', Icon: Boxes },
  service: { label: 'SERVICE', color: '#38bdf8', Icon: Cog },
  table: { label: 'TABLE', color: '#fbbf24', Icon: Database },
};

export interface EdgeKind {
  color: string;
  animated: boolean;
}

export const EDGE_KIND: Record<EdgeType, EdgeKind> = {
  routesTo: { color: '#2dd4bf', animated: false },
  dependsOn: { color: '#a78bfa', animated: false },
  calls: { color: '#565d70', animated: false },
  queries: { color: '#fbbf24', animated: true },
};
