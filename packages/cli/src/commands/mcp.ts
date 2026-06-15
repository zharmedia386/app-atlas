import { scan, overview, listNodes, findNodes, nodeDetail, toMermaid, subsystems, traceRoute, toAgentContext, graphHash, buildLayerInputs } from '@appatlas/core';
import type { NodeType, InsightLayer } from '@appatlas/core';
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { loadConfig } from '../config.js';
import { resolveSafeSource, isWithinRoot } from '../server.js';
import { saveInsight, insightsDir } from '../insights-store.js';

// All valid NodeType values — mirrors types.ts
const NODE_TYPES: [NodeType, ...NodeType[]] = [
  'route', 'controller', 'service', 'table',
  'event', 'queue', 'worker', 'guard', 'interceptor', 'pipe', 'middleware',
];

// All valid InsightLayer values — mirrors insights.ts
const INSIGHT_LAYERS: [InsightLayer, ...InsightLayer[]] = [
  'l1-system', 'l2a-features', 'l2b-api', 'l3-sequence', 'l4-files', 'l5-flow', 'connections',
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

  const server = new McpServer({ name: 'appatlas', version: '0.13.0' });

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

  // ---- tool: get_layer_inputs --------------------------------------------
  server.registerTool(
    'get_layer_inputs',
    {
      description:
        'Return the structured data slice an AI agent needs to synthesize the given insight layer. ' +
        'For l1-system this includes: dependencies (all npm package names), frameworks (detected web frameworks), ' +
        'orms (detected ORM names), dataStores (table names), externalHints (matched external-service dep names), and stats. ' +
        'Use this before calling save_insight to ground your synthesis in real graph data.',
      inputSchema: {
        layer: z
          .enum(INSIGHT_LAYERS)
          .describe('The insight layer to retrieve inputs for (e.g. "l1-system")'),
      },
    },
    (args) => {
      const inputs = buildLayerInputs(graph, args.layer);
      return {
        content: [{ type: 'text', text: JSON.stringify(inputs, null, 2) }],
      };
    },
  );

  // ---- tool: save_insight ------------------------------------------------
  server.registerTool(
    'save_insight',
    {
      description:
        'Save a synthesized insight for the given layer to disk (.appatlas/insights/<layer>.json). ' +
        'The insight is tagged with the current graph hash so staleness can be detected later. ' +
        'Call get_layer_inputs first to obtain the data needed for synthesis.',
      inputSchema: {
        layer: z
          .enum(INSIGHT_LAYERS)
          .describe('The insight layer being saved (e.g. "l1-system")'),
        data: z
          .record(z.string(), z.unknown())
          .describe('The synthesized insight data as a JSON object'),
      },
    },
    (args) => {
      const hash = graphHash(graph);
      const stored = saveInsight(root, config.outDir, args.layer, args.data, hash);
      const path = insightsDir(root, config.outDir) + `/${args.layer}.json`;
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ ok: true, path, layer: stored.layer, graphHash: stored.graphHash }),
          },
        ],
      };
    },
  );

  // ---- prompt: build_system_design --------------------------------------
  server.registerPrompt(
    'build_system_design',
    {
      description:
        'Instructs the AI agent to synthesize an L1 tech-stack/system architecture insight grounded in the ' +
        'live graph (dependencies, frameworks, ORMs, data stores, external services), then persist it via ' +
        'save_insight. Run this prompt to produce or refresh the l1-system layer.',
    },
    () => {
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                'You are an expert software architect. Your task is to synthesize an **L1 Tech-Stack / System Architecture** insight for this project.',
                '',
                'Steps:',
                '1. Call `get_layer_inputs` with `{ "layer": "l1-system" }` to retrieve the structured graph data.',
                '   The result contains:',
                '   - `dependencies`: sorted list of all npm package names in the project.',
                '   - `frameworks`: detected web frameworks (from route meta + controller nodes).',
                '   - `orms`: detected ORM/query-builder names (from table meta).',
                '   - `dataStores`: table node names (the data models / DB tables).',
                '   - `externalHints`: dependency names that match known external-service patterns (Redis, S3, Stripe, etc).',
                '   - `stats`: node/edge counts for context.',
                '',
                '2. From those signals, infer the **tech components** of the system and how they interact.',
                '   Use this mapping as guidance (be conservative — only assert what the data justifies):',
                '   - Next.js in `frameworks` → one `frontend` component (Next.js App / Pages) + one `api` component (Next.js Route Handlers / API Routes).',
                '   - NestJS in `frameworks` → one `backend` component (NestJS).',
                '   - Express / Fastify / Hono in `frameworks` → one `backend` or `api` component.',
                '   - Prisma / TypeORM / Drizzle / Sequelize in `orms` + SQL driver in `dependencies` → one `database` component (Postgres / MySQL / SQLite via <ORM>).',
                '   - `ioredis`, `redis`, `@upstash/redis` in `externalHints` → one `cache` component (Redis).',
                '   - `@aws-sdk/client-s3`, `minio`, `@google-cloud/storage`, `cloudinary` → one `storage` component.',
                '   - `liveblocks`, `pusher`, `ably`, `socket.io` → one `realtime` component.',
                '   - `clerk`, `better-auth`, `next-auth` → one `auth` component.',
                '   - `bullmq`, `bull`, `kafka`, `rabbitmq`, `amqplib`, `inngest` → one `queue` component.',
                '   - `stripe`, `openai`, `anthropic`, `@ai-sdk`, `langchain`, `sendgrid`, `resend`, `twilio`, `sentry` → individual `external` components.',
                '   - Other matched `externalHints` → `external` or `other` components as appropriate.',
                '',
                '3. Synthesize the result as a JSON object with EXACTLY this shape:',
                '   {',
                '     "summary": "<1-2 sentence description of what this system does and its primary tech stack>",',
                '     "components": [',
                '       {',
                '         "id": "<kebab-case stable id, e.g. next-frontend, postgres-db, redis-cache>",',
                '         "name": "<human-readable name, e.g. Next.js Frontend, PostgreSQL (via Prisma), Redis Cache>",',
                '         "kind": "<one of: frontend | backend | api | database | cache | queue | storage | auth | realtime | external | other>",',
                '         "tech": "<optional: specific technology name, e.g. Next.js 14, Prisma ORM, ioredis>"',
                '       }',
                '     ],',
                '     "interactions": [',
                '       {',
                '         "from": "<component id>",',
                '         "to": "<component id>",',
                '         "label": "<optional: short description of the data flow, e.g. SQL queries, REST calls, job dispatch>"',
                '       }',
                '     ],',
                '     "notes": "<optional: cross-cutting concerns, patterns, or architectural observations>"',
                '   }',
                '',
                '4. Rules for synthesis:',
                '   - Assign each component a stable `id` in kebab-case (e.g. `next-frontend`, `postgres-db`, `redis-cache`).',
                '   - Use ONLY components you can justify from the inputs — do NOT invent components not evidenced by the data.',
                '   - `interactions` describe data flow direction: e.g. frontend → api, api → database, api → cache, api → external.',
                '   - Every `from` and `to` in `interactions` must match an `id` in `components`.',
                '   - If Next.js is present, model it as BOTH a `frontend` and an `api` component (they are distinct layers even in a monolith).',
                '   - Be concrete and precise — this diagram will be used for onboarding, planning, and architecture reviews.',
                '',
                '5. Call `save_insight` with `{ "layer": "l1-system", "data": <your synthesized JSON> }` to persist the result.',
                '',
                '6. Confirm the save was successful and report the graph hash.',
              ].join('\n'),
            },
          },
        ],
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

  // ---- prompt: build_feature_areas --------------------------------------
  server.registerPrompt(
    'build_feature_areas',
    {
      description:
        'Instructs the AI agent to synthesize an L2a Feature Areas insight grounded in the live graph, ' +
        'then persist it via save_insight. Run this prompt to produce or refresh the l2a-features layer.',
    },
    () => {
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                'You are an expert software architect. Your task is to synthesize an **L2a Feature Areas** insight for this project.',
                '',
                'Steps:',
                '1. Call `get_layer_inputs` with `{ "layer": "l2a-features" }` to retrieve the structured graph data.',
                '   The result contains:',
                '   - `subsystems`: array of { name, nodeCount, counts } — the detected feature clusters.',
                '   - `members`: array of { name, nodes: [{ id, type, name }] } — the nodes in each subsystem.',
                '   - `crossEdges`: array of { source, target, relation, fromFeature, toFeature } — edges that cross subsystem boundaries.',
                '',
                '2. Synthesize the Feature Areas as a JSON object with EXACTLY this shape:',
                '   {',
                '     "features": [',
                '       {',
                '         "name": "<feature name — must match a subsystem name from the data>",',
                '         "description": "<what this feature area is responsible for>",',
                '         "subsystems": ["<subsystem names that make up this feature>"],',
                '         "routes": ["<route node names that belong to this feature>"],',
                '         "services": ["<service node names that belong to this feature>"],',
                '         "tables": ["<table node names accessed by this feature>"],',
                '         "relatedFeatures": ["<other feature names this one depends on or calls via crossEdges>"]',
                '       }',
                '     ]',
                '   }',
                '',
                '3. Rules for synthesis:',
                '   - Use ONLY real names from the `get_layer_inputs` data — subsystem names, node names, etc.',
                '   - Do NOT invent routes, services, tables, or feature names that are not in the data.',
                '   - Populate `routes`, `services`, `tables` from the `members` list for that subsystem.',
                '   - Populate `relatedFeatures` from `crossEdges` — a feature is related if it appears as `fromFeature` or `toFeature` in a cross-edge involving this feature.',
                '   - Be concrete and precise — this document will be used for onboarding and planning.',
                '',
                '4. Call `save_insight` with `{ "layer": "l2a-features", "data": <your synthesized JSON> }` to persist the result.',
                '',
                '5. Confirm the save was successful and report the graph hash.',
              ].join('\n'),
            },
          },
        ],
      };
    },
  );

  // ---- prompt: infer_connections -----------------------------------------
  server.registerPrompt(
    'infer_connections',
    {
      description:
        'Instructs the AI agent to infer missing edges between graph nodes that are likely related ' +
        'but have no existing edge (especially orphans and weakly-connected nodes), then persist via save_insight.',
    },
    () => {
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                'You are an expert software architect. Your task is to infer missing **Connections** in the architecture graph.',
                '',
                'Steps:',
                '1. Call `get_layer_inputs` with `{ "layer": "connections" }` to retrieve the structured graph data.',
                '   The result contains:',
                '   - `nodes`: array of { id, type, name, file } — all nodes in the graph.',
                '   - `edges`: array of { source, target, relation } — all existing edges.',
                '   - `orphans`: node ids with degree 0 (no edges at all).',
                '   - `weaklyConnected`: node ids with exactly 1 edge.',
                '',
                '2. For nodes that are clearly related but have NO edge between them — pay special attention to',
                '   `orphans` and `weaklyConnected` nodes — propose inferred edges. Signals to look for:',
                '   - A route whose name or path closely matches a service or controller name.',
                '   - A service whose name suggests it uses a particular table (e.g. "UserService" → "User" table).',
                '   - A worker or queue handler whose name matches an event or queue node.',
                '   - Naming patterns: "XService", "XController", "X" table often imply a routesTo/dependsOn/queries chain.',
                '',
                '3. Synthesize the inferred edges as a JSON object with EXACTLY this shape:',
                '   {',
                '     "edges": [',
                '       {',
                '         "source": "<existing node id from the data>",',
                '         "target": "<existing node id from the data>",',
                '         "relation": "<one of: routesTo | dependsOn | calls | queries | emits | listensTo | enqueues | processes | uses>",',
                '         "confidence": <number between 0 and 1>,',
                '         "rationale": "<short explanation of why this edge is likely>"',
                '       }',
                '     ]',
                '   }',
                '',
                '4. Rules for inference:',
                '   - ONLY use node ids that exist in the `nodes` array from `get_layer_inputs`. Never invent ids.',
                '   - NEVER propose an edge that already exists in the `edges` array.',
                '   - NEVER propose an edge where source === target.',
                '   - Be conservative: assign lower confidence (< 0.5) when evidence is weak or indirect.',
                '   - Use the most specific relation type that fits (prefer `queries` over `uses` for service→table).',
                '   - A high-confidence inference (≥ 0.8) requires a clear naming or structural match.',
                '',
                '5. Call `save_insight` with `{ "layer": "connections", "data": <your synthesized JSON> }` to persist the result.',
                '',
                '6. Confirm the save was successful and report the graph hash.',
              ].join('\n'),
            },
          },
        ],
      };
    },
  );

  // ---- prompt: build_sequences ------------------------------------------
  server.registerPrompt(
    'build_sequences',
    {
      description:
        'Instructs the AI agent to synthesize an L3 Sequence insight grounded in the live graph, ' +
        'enriching thin or missing traces with conservatively inferred steps, then persist via save_insight. ' +
        'Run this prompt to produce or refresh the l3-sequence layer.',
    },
    () => {
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                'You are an expert software architect. Your task is to synthesize an **L3 Sequence** insight for this project.',
                '',
                'Steps:',
                '1. Call `get_layer_inputs` with `{ "layer": "l3-sequence" }` to retrieve the structured graph data.',
                '   The result contains:',
                '   - `routes`: array of { id, method, path } — all route nodes.',
                '   - `traces`: array of { route: <id>, participants: [{id,type,name}], steps: [{from,to,relation}] } — statically traced sequences per route.',
                '   - `orphanRoutes`: route ids whose static trace has 0 steps (no downstream nodes were found).',
                '',
                '2. For each route in `orphanRoutes` OR whose trace has fewer than 2 steps, propose richer sequence steps.',
                '   Base your inference on:',
                '   - The route name and path (e.g. "GET /users" likely calls a "UserService" or similar).',
                '   - Other nodes visible in the `traces` participants lists across the whole graph.',
                '   - Common architectural patterns (route → service → table).',
                '',
                '3. Synthesize the result as a JSON object with EXACTLY this shape:',
                '   {',
                '     "sequences": [',
                '       {',
                '         "route": "<route node id from the data>",',
                '         "steps": [',
                '           {',
                '             "from": "<node id from the data>",',
                '             "to": "<node id from the data>",',
                '             "relation": "<routesTo|dependsOn|calls|queries|emits|listensTo|enqueues|processes|uses>",',
                '             "inferred": true,   // ONLY present and true for AI-added steps',
                '             "note": "<optional: brief rationale for the inference>"',
                '           }',
                '         ]',
                '       }',
                '     ]',
                '   }',
                '',
                '4. Rules for synthesis:',
                '   - Include ALL routes from the `routes` list — both statically traced and orphan ones.',
                '   - For statically traced routes, copy their steps verbatim (no `inferred` field on those steps).',
                '   - For inferred steps, set `"inferred": true` and add a short `note` explaining the reasoning.',
                '   - ONLY use node ids that appear in the `routes` or `traces[*].participants` data. Never invent ids.',
                '   - NEVER propose a step where `from === to`.',
                '   - Be conservative: if you are not reasonably confident, omit the step rather than guess.',
                '   - Use the most specific relation type that fits the architectural role.',
                '',
                '5. Call `save_insight` with `{ "layer": "l3-sequence", "data": <your synthesized JSON> }` to persist the result.',
                '',
                '6. Confirm the save was successful and report the graph hash.',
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
