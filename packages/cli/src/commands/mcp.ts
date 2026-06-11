import { scan, overview, listNodes, findNodes, nodeDetail, toMermaid } from '@appatlas/core';
import type { NodeType } from '@appatlas/core';
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { loadConfig } from '../config.js';
import { resolveSafeSource, isWithinRoot } from '../server.js';

// All valid NodeType values — mirrors types.ts
const NODE_TYPES: [NodeType, ...NodeType[]] = [
  'route', 'controller', 'service', 'table',
  'event', 'queue', 'worker', 'guard', 'interceptor', 'pipe', 'middleware',
];

export async function runMcp(pathArg: string): Promise<void> {
  const root = resolve(pathArg);
  const config = await loadConfig(root);

  // Scan the project fresh (no prior graph.json required)
  const graph = scan(root, {
    include: config.include,
    exclude: config.exclude,
    generatedAt: new Date().toISOString(),
  });

  // Log only to stderr — stdout is reserved for the MCP protocol
  console.error(`[appatlas mcp] scanned ${root} — ${graph.nodes.length} nodes, ${graph.edges.length} edges`);

  const server = new McpServer({ name: 'appatlas', version: '0.2.1' });

  // ---- tool: get_overview ------------------------------------------------
  server.registerTool(
    'get_overview',
    {
      description: 'Return a high-level summary of the scanned architecture graph (node/edge counts by type).',
    },
    () => {
      return {
        content: [{ type: 'text', text: JSON.stringify(overview(graph), null, 2) }],
      };
    },
  );

  // ---- tool: list_nodes --------------------------------------------------
  server.registerTool(
    'list_nodes',
    {
      description: 'List all nodes in the graph, optionally filtered by node type.',
      inputSchema: {
        type: z.enum(NODE_TYPES).optional().describe('Filter by node type (e.g. "route", "service", "table")'),
      },
    },
    (args) => {
      const nodes = listNodes(graph, args.type);
      return {
        content: [{ type: 'text', text: JSON.stringify(nodes, null, 2) }],
      };
    },
  );

  // ---- tool: find_nodes --------------------------------------------------
  server.registerTool(
    'find_nodes',
    {
      description: 'Find nodes whose name contains the given query string (case-insensitive). Returns up to 25 results.',
      inputSchema: {
        query: z.string().describe('Search string to match against node names'),
      },
    },
    (args) => {
      const nodes = findNodes(graph, args.query);
      return {
        content: [{ type: 'text', text: JSON.stringify(nodes, null, 2) }],
      };
    },
  );

  // ---- tool: get_node ----------------------------------------------------
  server.registerTool(
    'get_node',
    {
      description: 'Get full details for a node including its incoming and outgoing edges. Accepts an exact node id, exact name (case-insensitive), or a name substring.',
      inputSchema: {
        id_or_name: z.string().describe('Node id or name to look up'),
      },
    },
    (args) => {
      const detail = nodeDetail(graph, args.id_or_name);
      const text = detail
        ? JSON.stringify(detail, null, 2)
        : JSON.stringify({ error: 'not found' });
      return {
        content: [{ type: 'text', text }],
      };
    },
  );

  // ---- tool: get_source --------------------------------------------------
  server.registerTool(
    'get_source',
    {
      description: 'Read ±6 lines of source code around a given line number. The file path must be relative to the project root (or an absolute path within the root).',
      inputSchema: {
        file: z.string().describe('File path relative to the project root'),
        line: z.number().int().min(1).describe('Line number to center the snippet on'),
      },
    },
    (args) => {
      let abs: string;
      try {
        abs = resolveSafeSource(root, args.file);
      } catch {
        return { content: [{ type: 'text', text: JSON.stringify({ error: 'invalid source path' }) }] };
      }

      if (!existsSync(abs)) {
        return { content: [{ type: 'text', text: JSON.stringify({ error: 'source file not found' }) }] };
      }

      // Re-verify real (symlink-resolved) path stays inside root
      let real: string;
      try {
        real = realpathSync(abs);
      } catch {
        return { content: [{ type: 'text', text: JSON.stringify({ error: 'could not resolve file path' }) }] };
      }

      if (!isWithinRoot(root, real)) {
        return { content: [{ type: 'text', text: JSON.stringify({ error: 'path outside project root' }) }] };
      }

      const lines = readFileSync(real, 'utf8').split('\n');
      const from = Math.max(0, args.line - 7); // 0-indexed; ±6 lines
      const to = Math.min(lines.length, args.line + 6);
      const snippet = lines.slice(from, to).join('\n');
      const text = JSON.stringify({ file: args.file, from: from + 1, snippet });
      return { content: [{ type: 'text', text }] };
    },
  );

  // ---- tool: export_mermaid ----------------------------------------------
  server.registerTool(
    'export_mermaid',
    {
      description: 'Export the full architecture graph as a Mermaid flowchart diagram string.',
    },
    () => {
      return {
        content: [{ type: 'text', text: toMermaid(graph) }],
      };
    },
  );

  // Connect via stdio — after this the process stays alive until stdin closes
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
