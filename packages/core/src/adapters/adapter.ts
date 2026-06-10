import type { Project } from 'ts-morph';
import type { DiscoverResult } from '../types.js';

export interface Adapter {
  name: string;
  discover(project: Project): DiscoverResult;
}
