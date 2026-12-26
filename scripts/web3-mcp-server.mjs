#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  AI_QUERY_LIMITS,
  LANGUAGES,
  LEARNER_ROLES,
  composeContext,
  createManifest,
  getLearningPath,
  listMonetizableTools,
  lookupGlossary,
  readLesson,
  searchContent,
} from './ai-content-core.mjs';
import {
  decodeBitcoinScript,
  decodeEvmCalldata,
  inspectWeb3Address,
} from '../src/utils/protocolDecoder.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

async function loadGeneratedIndex() {
  const indexPath = path.join(projectRoot, 'ai', 'content-index.json');
  try {
    const index = JSON.parse(await readFile(indexPath, 'utf8'));
    index.projectRoot = projectRoot;
    return index;
  } catch (error) {
    throw new Error(
      `AI content index is missing or invalid at ai/content-index.json. Run "npm run ai:index" before starting the MCP server. Original error: ${error.message}`
    );
  }
}

function jsonResult(data, summary) {
  return {
    content: [
      {
        type: 'text',
        text: summary
          ? `${summary}\n\n${JSON.stringify(data, null, 2)}`
          : JSON.stringify(data, null, 2),
      },
    ],
    structuredContent: data,
  };
}

function toolAnnotations() {
  return {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  };
}

export async function createWeb3McpServer() {
  const index = await loadGeneratedIndex();
  const manifest = createManifest(index);

  const server = new McpServer(
    {
      name: 'get-started-with-web3',
      version: '2.0.0',
    },
    {
      instructions:
        'Read-only Web3 learning content and offline protocol decoding server. Use citations from returned lessons and highlight security risk flags when explaining decoded transactions or addresses.',
    }
  );

  server.registerTool(
    'search_web3_content',
    {
      title: 'Search Web3 Course Content',
      description: 'Search lesson titles, headings, excerpts, and glossary definitions.',
      inputSchema: {
        query: z
          .string()
          .min(1)
          .max(AI_QUERY_LIMITS.maxQueryLength)
          .describe('Search query, such as "Bitcoin RPC" or "智能合约安全".'),
        lang: z.enum(LANGUAGES).default('zh').describe('Preferred lesson language.'),
        limit: z
          .number()
          .int()
          .min(AI_QUERY_LIMITS.search.min)
          .max(AI_QUERY_LIMITS.search.max)
          .default(AI_QUERY_LIMITS.search.default)
          .describe('Maximum result count.'),
        includeGlossary: z.boolean().default(true).describe('Whether to include glossary matches.'),
      },
      annotations: toolAnnotations(),
      _meta: { x402: { enabled: false } },
    },
    async ({ query, lang, limit, includeGlossary }) => {
      const result = searchContent(index, { query, lang, limit, includeGlossary });
      return jsonResult(result, `Found ${result.results.length} result(s) for ${query}.`);
    }
  );

  server.registerTool(
    'read_web3_lesson',
    {
      title: 'Read Web3 Lesson',
      description: 'Read a full lesson by lang plus moduleId/lessonId or content path.',
      inputSchema: {
        lang: z.enum(LANGUAGES).default('zh'),
        moduleId: z.string().max(64).optional().describe('Course module id, for example module-4.'),
        lessonId: z.string().max(64).optional().describe('Lesson id inside the module, for example 4-2.'),
        path: z.string().max(256).optional().describe('Language-agnostic content path from courseData.js.'),
      },
      annotations: toolAnnotations(),
      _meta: { x402: { enabled: false } },
    },
    async ({ lang, moduleId, lessonId, path: lessonPath }) => {
      const lesson = await readLesson(index, { lang, moduleId, lessonId, path: lessonPath });
      return jsonResult(
        lesson,
        `Read ${lesson.lang}/${lesson.moduleId}/${lesson.lessonId}: ${lesson.title}.`
      );
    }
  );

  server.registerTool(
    'get_learning_path',
    {
      title: 'Get Learning Path',
      description: 'Return a role-based learning path for a Web3 learner.',
      inputSchema: {
        role: z.enum(LEARNER_ROLES).default('beginner'),
        lang: z.enum(LANGUAGES).default('zh'),
      },
      annotations: toolAnnotations(),
      _meta: { x402: { enabled: false } },
    },
    async ({ role, lang }) => {
      const result = getLearningPath(index, { role, lang });
      return jsonResult(
        result,
        `Learning path for ${role} (${lang}) has ${result.lessons.length} lesson(s).`
      );
    }
  );

  server.registerTool(
    'lookup_web3_glossary',
    {
      title: 'Lookup Web3 Glossary',
      description: 'Search concise glossary entries for Web3 concepts.',
      inputSchema: {
        query: z
          .string()
          .max(AI_QUERY_LIMITS.maxQueryLength)
          .optional()
          .describe('Glossary term or concept to search.'),
        limit: z
          .number()
          .int()
          .min(AI_QUERY_LIMITS.glossary.min)
          .max(AI_QUERY_LIMITS.glossary.max)
          .default(AI_QUERY_LIMITS.glossary.default),
      },
      annotations: toolAnnotations(),
      _meta: { x402: { enabled: false } },
    },
    async ({ query, limit }) => {
      const result = lookupGlossary(index, { query, limit });
      return jsonResult(result, `Found ${result.results.length} glossary entrie(s).`);
    }
  );

  server.registerTool(
    'compose_web3_context',
    {
      title: 'Compose Web3 Context',
      description: 'Build a bounded context pack with citations for a topic.',
      inputSchema: {
        topic: z.string().min(1).max(AI_QUERY_LIMITS.maxQueryLength),
        lang: z.enum(LANGUAGES).default('zh'),
        limit: z
          .number()
          .int()
          .min(AI_QUERY_LIMITS.compose.minLimit)
          .max(AI_QUERY_LIMITS.compose.maxLimit)
          .default(AI_QUERY_LIMITS.compose.defaultLimit),
        maxChars: z
          .number()
          .int()
          .min(AI_QUERY_LIMITS.compose.minChars)
          .max(AI_QUERY_LIMITS.compose.maxChars)
          .default(AI_QUERY_LIMITS.compose.defaultMaxChars),
      },
      annotations: toolAnnotations(),
      _meta: { x402: { enabled: false } },
    },
    async ({ topic, lang, limit, maxChars }) => {
      const result = await composeContext(index, { topic, lang, limit, maxChars });
      return jsonResult(
        result,
        `Composed context for ${topic} with ${result.citations.length} citation(s).`
      );
    }
  );

  server.registerTool(
    'list_monetizable_tools',
    {
      title: 'List Monetizable Tools',
      description:
        'List future x402-ready paid tool metadata. This server does not enforce payment.',
      annotations: toolAnnotations(),
      _meta: { x402: { enabled: false } },
    },
    async () => {
      const tools = listMonetizableTools(index);
      return jsonResult(
        { tools },
        `Found ${tools.length} future monetizable tool(s). Payment metadata is advisory only in local MCP.`
      );
    }
  );

  server.registerTool(
    'decode_evm_calldata',
    {
      title: 'Decode EVM Calldata',
      description:
        'Decode raw EVM transaction calldata offline (4-byte selector, ABI parameters, and approval/burn security warnings).',
      inputSchema: {
        calldata: z
          .string()
          .min(1)
          .max(524288)
          .describe('Hex-encoded EVM transaction calldata (with or without 0x prefix).'),
      },
      annotations: toolAnnotations(),
      _meta: { x402: { enabled: false } },
    },
    async ({ calldata }) => {
      const result = decodeEvmCalldata(calldata);
      const summary = result.ok
        ? result.recognized
          ? `Decoded ${result.signature} (${result.standard}) — riskLevel: ${result.riskLevel}.`
          : `Unrecognized selector ${result.selector} (${result.wordCount} ABI words) — riskLevel: ${result.riskLevel}.`
        : `Calldata decode failed: ${result.error}`;
      return jsonResult(result, summary);
    }
  );

  server.registerTool(
    'decode_bitcoin_script',
    {
      title: 'Decode Bitcoin Script',
      description:
        'Disassemble raw hex Bitcoin Script (scriptPubKey, OP_RETURN, or coinbase) offline into opcodes, template type, and ASCII payloads.',
      inputSchema: {
        scriptHex: z
          .string()
          .min(1)
          .max(524288)
          .describe('Hex-encoded Bitcoin script bytes (with or without 0x prefix).'),
      },
      annotations: toolAnnotations(),
      _meta: { x402: { enabled: false } },
    },
    async ({ scriptHex }) => {
      const result = decodeBitcoinScript(scriptHex);
      const summary = result.ok
        ? `Decoded ${result.scriptType} (${result.byteLength} bytes): ${result.asm}`
        : `Bitcoin script decode failed: ${result.error}`;
      return jsonResult(result, summary);
    }
  );

  server.registerTool(
    'inspect_web3_address',
    {
      title: 'Inspect Web3 Address',
      description:
        'Classify and validate Bitcoin (Bech32/Bech32m checksum verified, Base58) or EVM addresses offline with security warnings.',
      inputSchema: {
        address: z
          .string()
          .min(1)
          .max(256)
          .describe('Bitcoin (1..., 3..., bc1q..., bc1p..., tb1...) or EVM (0x...) address.'),
      },
      annotations: toolAnnotations(),
      _meta: { x402: { enabled: false } },
    },
    async ({ address }) => {
      const result = inspectWeb3Address(address);
      const summary = result.ok
        ? `${result.valid ? 'Valid' : 'Invalid'} ${result.ecosystem} address (${result.addressType}).`
        : `Address inspection failed: ${result.error}`;
      return jsonResult(result, summary);
    }
  );

  server.registerResource(
    'manifest',
    'web3://manifest',
    {
      title: 'Get Started With Web3 AI Manifest',
      description: 'Machine-readable service manifest with MCP and x402 metadata.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        { uri: uri.href, mimeType: 'application/json', text: JSON.stringify(manifest, null, 2) },
      ],
    })
  );

  server.registerResource(
    'content-index',
    'web3://content-index',
    {
      title: 'Get Started With Web3 Content Index',
      description: 'Searchable bilingual lesson and glossary index.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        { uri: uri.href, mimeType: 'application/json', text: JSON.stringify(index, null, 2) },
      ],
    })
  );

  server.registerPrompt(
    'web3_lesson_tutor',
    {
      title: 'Web3 Lesson Tutor',
      description: 'Teach a Web3 topic using repository citations.',
      argsSchema: {
        topic: z.string().min(1).max(AI_QUERY_LIMITS.maxQueryLength).describe('Topic to teach.'),
        lang: z.enum(LANGUAGES).default('zh'),
      },
    },
    ({ topic, lang }) => ({
      description: `Teach ${topic} with Get-Started-with-Web3 citations.`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Use the MCP tools from this server to teach "${topic}" in ${lang}. Cite lesson files and public URLs from returned results.`,
          },
        },
      ],
    })
  );

  server.registerPrompt(
    'web3_builder_plan',
    {
      title: 'Web3 Builder Plan',
      description: 'Turn a Web3 build goal into a study and implementation path.',
      argsSchema: {
        goal: z
          .string()
          .min(1)
          .max(AI_QUERY_LIMITS.maxQueryLength)
          .describe('Project or learning goal.'),
        lang: z.enum(LANGUAGES).default('zh'),
      },
    },
    ({ goal, lang }) => ({
      description: `Build plan for ${goal}.`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Use get_learning_path, search_web3_content, and compose_web3_context to create a practical ${lang} Web3 builder plan for: ${goal}. Include citations.`,
          },
        },
      ],
    })
  );

  return server;
}

async function main() {
  const server = await createWeb3McpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

if (process.argv[1] === __filename) {
  main().catch((error) => {
    console.error('[mcp:web3] Failed:', error.message);
    process.exitCode = 1;
  });
}
