import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  AI_QUERY_LIMITS,
  LANGUAGES,
  LEARNER_ROLES,
  REST_API_METADATA,
  createManifest,
  getLearningPath,
  lookupGlossary,
  searchContent,
} from '../scripts/ai-content-core.mjs';
import { OPENAPI_DOCUMENT } from './openapi.mjs';

const API_PREFIX = '/api/v1';
const CACHE_CONTROL = 'public, max-age=300, stale-while-revalidate=86400';
const contentIndexPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../ai/content-index.json'
);
const languageSchema = z.enum(LANGUAGES);
const roleSchema = z.enum(LEARNER_ROLES);
let contentIndexPromise;

class ApiInputError extends Error {}

export async function handleWeb3ApiRequest(request, response) {
  setCorsHeaders(response);

  if (request.method === 'OPTIONS') {
    response.statusCode = 204;
    response.end();
    return;
  }

  if (request.method !== 'GET') {
    sendJson(response, {
      status: 405,
      body: {
        error: { code: 'METHOD_NOT_ALLOWED', message: 'Only GET and OPTIONS are supported' },
      },
      cacheable: false,
    });
    return;
  }

  try {
    const url = new URL(request.url || '/', 'http://localhost');
    const route = normalizeRoute(url.pathname);
    const index = route === 'openapi.json' ? null : await loadContentIndex();
    const result = dispatchRoute(route, url.searchParams, index);
    sendJson(response, result);
  } catch (error) {
    if (error instanceof ApiInputError) {
      sendJson(response, {
        status: 400,
        body: { error: { code: 'INVALID_QUERY', message: error.message } },
        cacheable: false,
      });
      return;
    }

    sendJson(response, {
      status: 500,
      body: {
        error: { code: 'INTERNAL_ERROR', message: 'The API could not process this request' },
      },
      cacheable: false,
    });
  }
}

export async function fetchWeb3Api(input, init = {}) {
  const rawUrl = input instanceof URL ? `${input.pathname}${input.search}` : String(input || '/');
  const requestUrl = /^https?:\/\//i.test(rawUrl)
    ? (() => {
        const parsed = new URL(rawUrl);
        return `${parsed.pathname}${parsed.search}`;
      })()
    : rawUrl;
  const headers = new Headers();
  let statusCode = 200;
  let payload = '';

  await handleWeb3ApiRequest(
    {
      method: init.method || 'GET',
      url: requestUrl,
    },
    {
      get statusCode() {
        return statusCode;
      },
      set statusCode(value) {
        statusCode = value;
      },
      setHeader(name, value) {
        headers.set(name, String(value));
      },
      end(chunk = '') {
        payload = String(chunk);
      },
    }
  );

  return new Response(statusCode === 204 ? null : payload, {
    status: statusCode,
    headers,
  });
}

function dispatchRoute(route, searchParams, index) {
  if (route === '') {
    return { status: 200, body: createApiDescription() };
  }

  if (route === 'openapi.json') {
    return { status: 200, body: OPENAPI_DOCUMENT };
  }

  if (route === 'manifest') {
    return {
      status: 200,
      body: { data: { ...createManifest(index), restApi: REST_API_METADATA } },
    };
  }

  if (route === 'search') {
    const query = parseText(searchParams.get('q'), 'q', true);
    const lang = parseLanguage(searchParams.get('lang'));
    const limit = parseInteger(searchParams.get('limit'), 'limit', {
      fallback: AI_QUERY_LIMITS.search.default,
      minimum: AI_QUERY_LIMITS.search.min,
      maximum: AI_QUERY_LIMITS.search.max,
    });
    const result = searchContent(index, { query, lang, limit });
    return { status: 200, body: { data: result.results, meta: { query, lang, limit } } };
  }

  if (route === 'lessons') {
    return listLessons(index, searchParams);
  }

  if (route.startsWith('lessons/')) {
    return findLesson(index, route);
  }

  if (route === 'glossary') {
    const query = parseText(searchParams.get('q'), 'q');
    const limit = parseInteger(searchParams.get('limit'), 'limit', {
      fallback: AI_QUERY_LIMITS.glossary.default,
      minimum: AI_QUERY_LIMITS.glossary.min,
      maximum: AI_QUERY_LIMITS.glossary.max,
    });
    const result = lookupGlossary(index, { query, limit });
    return { status: 200, body: { data: result.results, meta: { query, limit } } };
  }

  if (route === 'learning-path') {
    const role = parseRole(searchParams.get('role'));
    const lang = parseLanguage(searchParams.get('lang'));
    return { status: 200, body: { data: getLearningPath(index, { role, lang }) } };
  }

  return {
    status: 404,
    body: { error: { code: 'NOT_FOUND', message: 'Endpoint not found' } },
    cacheable: false,
  };
}

function listLessons(index, searchParams) {
  const lang = parseLanguage(searchParams.get('lang'));
  const moduleId = parseText(searchParams.get('moduleId'), 'moduleId');
  const limit = parseInteger(searchParams.get('limit'), 'limit', {
    fallback: AI_QUERY_LIMITS.lessons.default,
    minimum: AI_QUERY_LIMITS.lessons.min,
    maximum: AI_QUERY_LIMITS.lessons.max,
  });
  const offset = parseInteger(searchParams.get('offset'), 'offset', {
    fallback: 0,
    minimum: 0,
    maximum: Number.MAX_SAFE_INTEGER,
  });
  const lessons = index.lessons.filter(
    (lesson) => lesson.lang === lang && (!moduleId || lesson.moduleId === moduleId)
  );

  return {
    status: 200,
    body: {
      data: lessons.slice(offset, offset + limit),
      meta: { lang, moduleId: moduleId || null, limit, offset, total: lessons.length },
    },
  };
}

function findLesson(index, route) {
  const segments = route.split('/');
  if (segments.length !== 4) {
    return {
      status: 404,
      body: { error: { code: 'NOT_FOUND', message: 'Endpoint not found' } },
      cacheable: false,
    };
  }

  const [, rawLang, moduleId, lessonId] = segments;
  const lang = parseLanguage(rawLang);
  const lesson = index.lessons.find(
    (candidate) =>
      candidate.lang === lang && candidate.moduleId === moduleId && candidate.lessonId === lessonId
  );

  if (!lesson) {
    return {
      status: 404,
      body: { error: { code: 'LESSON_NOT_FOUND', message: 'Lesson not found' } },
      cacheable: false,
    };
  }

  return { status: 200, body: { data: lesson } };
}

function parseLanguage(value) {
  const result = languageSchema.safeParse(value || 'zh');
  if (!result.success) {
    throw new ApiInputError(`lang must be one of: ${LANGUAGES.join(', ')}`);
  }
  return result.data;
}

function parseRole(value) {
  const result = roleSchema.safeParse(value || 'beginner');
  if (!result.success) {
    throw new ApiInputError(`role must be one of: ${LEARNER_ROLES.join(', ')}`);
  }
  return result.data;
}

function parseInteger(value, name, { fallback, minimum, maximum }) {
  if (value === null) {
    return fallback;
  }
  const trimmed = String(value).trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new ApiInputError(`${name} must be an integer between ${minimum} and ${maximum}`);
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new ApiInputError(`${name} must be an integer between ${minimum} and ${maximum}`);
  }
  return parsed;
}

function parseText(value, name, required = false) {
  const normalized = String(value || '').trim();
  if (required && !normalized) {
    throw new ApiInputError(`${name} is required`);
  }
  if (normalized.length > AI_QUERY_LIMITS.maxQueryLength) {
    throw new ApiInputError(`${name} must be at most ${AI_QUERY_LIMITS.maxQueryLength} characters`);
  }
  return normalized;
}

function normalizeRoute(pathname) {
  const normalizedPathname = pathname.replace(/\/+$/, '') || '/';
  if (normalizedPathname === API_PREFIX) {
    return '';
  }
  if (!normalizedPathname.startsWith(`${API_PREFIX}/`)) {
    return '__not_found__';
  }
  return normalizedPathname.slice(API_PREFIX.length + 1);
}

function createApiDescription() {
  return {
    name: 'Get Started with Web3',
    version: 'v1',
    description: 'Free, read-only access to bilingual Web3 learning content.',
    authentication: 'None',
    documentation: `${API_PREFIX}/openapi.json`,
    endpoints: [
      `${API_PREFIX}/manifest`,
      `${API_PREFIX}/lessons`,
      `${API_PREFIX}/search`,
      `${API_PREFIX}/glossary`,
      `${API_PREFIX}/learning-path`,
    ],
  };
}

function loadContentIndex() {
  if (!contentIndexPromise) {
    contentIndexPromise = readFile(contentIndexPath, 'utf8')
      .then((content) => JSON.parse(content))
      .catch((error) => {
        contentIndexPromise = undefined;
        throw error;
      });
  }
  return contentIndexPromise;
}

function setCorsHeaders(response) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  response.setHeader('X-Content-Type-Options', 'nosniff');
}

function sendJson(response, { status, body, cacheable = true }) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', cacheable ? CACHE_CONTROL : 'no-store');
  response.end(JSON.stringify(body));
}
