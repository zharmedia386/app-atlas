import { scan, overview, listNodes, findNodes, nodeDetail, toMermaid, subsystems, traceRoute, toAgentContext } from '@appatlas/core';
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
    architecture: config.architecture,
  });

  // Log only to stderr — stdout is reserved for the MCP protocol
  console.error(`[appatlas mcp] scanned ${root} — ${graph.nodes.length} nodes, ${graph.edges.length} edges`);

  const server = new McpServer({ name: 'appatlas', version: '0.10.0' });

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

  // ---- tool: get_subsystems ----------------------------------------------
  server.registerTool(
    'get_subsystems',
    {
      description:
        'Return a structured list of subsystems derived from the architecture graph. ' +
        'Each subsystem is a connected component of nodes (routes, services, tables, etc.) ' +
        'grouped by their relationships, with counts and a human-readable name.',
    },
    () => {
      return {
        content: [{ type: 'text', text: JSON.stringify(subsystems(graph), null, 2) }],
      };
    },
  );

  // ---- tool: get_health --------------------------------------------------
  server.registerTool(
    'get_health',
    {
      description:
        'Return the full code-health report for the scanned project. ' +
        'Includes cyclomatic complexity hotspots, god files (large/complex files), ' +
        'orphan nodes (graph nodes with no edges), N+1 query hints, and a summary.',
    },
    () => {
      return {
        content: [{ type: 'text', text: JSON.stringify(graph.health ?? null, null, 2) }],
      };
    },
  );

  // ---- tool: trace_route -------------------------------------------------
  server.registerTool(
    'trace_route',
    {
      description:
        'Trace all nodes reachable from a route via outgoing edges (BFS). ' +
        'Returns the route node, each traversal step (from/relation/to), and all reachable nodes. ' +
        'Accepts an exact node id, exact route name, meta.path, or a name substring.',
      inputSchema: {
        route: z.string().describe('Route id, name, path (e.g. "/api/projects"), or name substring'),
      },
    },
    (args) => {
      const result = traceRoute(graph, args.route);
      const text = result
        ? JSON.stringify(result, null, 2)
        : JSON.stringify({ error: 'not found' });
      return {
        content: [{ type: 'text', text }],
      };
    },
  );

  // ---- tool: get_context -------------------------------------------------
  server.registerTool(
    'get_context',
    {
      description:
        'Return a deterministic Markdown architecture context string suitable for pasting ' +
        'into an AI system prompt or rules file. Covers overview, subsystems, routes, data, ' +
        'and health hotspots. Equivalent to running `appatlas context`.',
    },
    () => {
      return {
        content: [{ type: 'text', text: toAgentContext(graph) }],
      };
    },
  );

  // ---- tool: get_file_graph ----------------------------------------------
  server.registerTool(
    'get_file_graph',
    {
      description:
        'Return the file-level import/export graph for the scanned project. ' +
        'Includes all source file nodes (with path, line count, import/export counts), ' +
        'directed import edges between local files, and any detected circular dependency cycles.',
    },
    () => {
      return {
        content: [{ type: 'text', text: JSON.stringify(graph.files ?? null, null, 2) }],
      };
    },
  );

  // ---- tool: get_violations -----------------------------------------------
  server.registerTool(
    'get_violations',
    {
      description:
        'Return all architecture rule violations detected in the scanned project. ' +
        'Violations are produced when file imports break the layer dependency rules ' +
        'configured in appatlas.config under `architecture`. ' +
        'Returns an empty array if no rules are configured or no violations are found.',
    },
    () => {
      return {
        content: [{ type: 'text', text: JSON.stringify(graph.violations ?? [], null, 2) }],
      };
    },
  );

  // ---- prompt: explain_architecture --------------------------------------
  server.registerPrompt(
    'explain_architecture',
    {
      description:
        'Generates a prompt instructing the AI agent to narrate the full architecture of the scanned project, ' +
        'grouped by subsystem, citing file:line references.',
    },
    () => {
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                'You are an expert software architect. Using the AppAtlas MCP tools, narrate the full architecture of this project.',
                '',
                'Steps:',
                '1. Call `get_overview` to understand the project scale (node/edge counts by type).',
                '2. Call `get_subsystems` to get the list of subsystems (connected components).',
                '3. For each subsystem, explain:',
                '   - What the subsystem is responsible for (its purpose/domain).',
                '   - Which routes belong to it and what HTTP operations they expose.',
                '   - Which services/controllers handle the logic.',
                '   - Which database tables or external services are accessed.',
                '   - Use `get_node` for any node whose details you need.',
                '   - Use `get_source` to cite exact file:line references for key files.',
                '4. Conclude with a brief summary of how the subsystems relate to each other.',
                '',
                'Rules:',
                '- Group your narration by subsystem.',
                '- Cite every claim with a file:line reference via `get_source`.',
                '- Do not speculate beyond what the graph tells you.',
                '- Be concrete and precise — engineers will use this to onboard.',
              ].join('\n'),
            },
          },
        ],
      };
    },
  );

  // ---- prompt: explain_subsystem -----------------------------------------
  server.registerPrompt(
    'explain_subsystem',
    {
      description:
        'Generates a prompt instructing the AI agent to give a deep-dive explanation of a single named subsystem, ' +
        'including request flow, files, and table interactions.',
      argsSchema: {
        subsystem: z.string().describe('The subsystem name to explain (e.g. "projects", "users")'),
      },
    },
    (args) => {
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `You are an expert software architect. Using the AppAtlas MCP tools, give a detailed explanation of the **${args.subsystem}** subsystem.`,
                '',
                'Steps:',
                `1. Call \`get_subsystems\` and locate the subsystem named "${args.subsystem}" (case-insensitive). If not found, list available subsystem names and stop.`,
                '2. For each route in the subsystem:',
                '   a. Call `trace_route` with the route name to get the full request flow.',
                '   b. For each node in the trace, call `get_node` to get its details.',
                '   c. Call `get_source` on key files to cite exact file:line locations.',
                '3. Narrate:',
                '   - The subsystem\'s responsibility and domain boundaries.',
                '   - The request flow for each route: route → controller/service → table/external.',
                '   - Key implementation files and what they contain.',
                '   - Which database tables are queried or mutated and how.',
                '   - Any notable patterns (guards, middleware, events, queues).',
                '',
                'Rules:',
                '- Be concrete: cite every claim with `file:line` via `get_source`.',
                '- Do not speculate beyond what the graph and source files show.',
                '- Use plain English; avoid jargon unless citing actual code.',
              ].join('\n'),
            },
          },
        ],
      };
    },
  );

  // Connect via stdio — after this the process stays alive until stdin closes
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
