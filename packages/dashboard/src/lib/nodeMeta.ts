import {
  Route,
  Boxes,
  Cog,
  Database,
  Zap,
  Layers,
  Cpu,
  ShieldCheck,
  Radio,
  Filter,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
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
  event: { label: 'EVENT', color: '#f472b6', Icon: Zap },
  queue: { label: 'QUEUE', color: '#fb923c', Icon: Layers },
  worker: { label: 'WORKER', color: '#a3e635', Icon: Cpu },
  guard: { label: 'GUARD', color: '#f87171', Icon: ShieldCheck },
  interceptor: { label: 'INTERCEPTOR', color: '#818cf8', Icon: Radio },
  pipe: { label: 'PIPE', color: '#22d3ee', Icon: Filter },
  middleware: { label: 'MIDDLEWARE', color: '#94a3b8', Icon: Workflow },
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
  emits: { color: '#f472b6', animated: true },
  listensTo: { color: '#f472b6', animated: false },
  enqueues: { color: '#fb923c', animated: true },
  processes: { color: '#a3e635', animated: false },
  uses: { color: '#94a3b8', animated: false },
};
