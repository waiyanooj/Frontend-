import { API_BASE_URL, normalizeApiBaseUrl } from '../config/env.js';

const API_PREFIX = '/api';
const CSRF_HEADER_NAME = 'X-CSRF-Protection';
const CSRF_HEADER_VALUE = '1';

export class ApiHttpError extends Error {
  constructor({ status, code, message, data }) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export class ApiNetworkError extends Error {
  constructor(cause) {
    super('Unable to reach the server. Please try again.');
    this.name = 'ApiNetworkError';
    this.cause = cause;
  }
}

export class ApiResponseParseError extends Error {
  constructor({ status, cause }) {
    super('The server returned an unreadable response.');
    this.name = 'ApiResponseParseError';
    this.status = status;
    this.code = 'RESPONSE_PARSE_FAILED';
    this.cause = cause;
  }
}

function assertApiPath(path) {
  if (
    typeof path !== 'string'
    || !path.startsWith('/')
    || path.startsWith('//')
  ) {
    throw new TypeError('API requests require a relative API path that starts with /.');
  }
  if (path.split('/').includes('..')) {
    throw new TypeError('API paths must not contain traversal segments.');
  }
  const resolved = new URL(`${API_PREFIX}${path}`, 'https://api-boundary.invalid');
  if (!resolved.pathname.startsWith(`${API_PREFIX}/`)) {
    throw new TypeError('API paths must remain below /api/.');
  }
}

function responseIsJson(response) {
  return response.headers.get('content-type')?.toLowerCase().includes('json');
}

async function parseResponse(response, responseType) {
  if (responseType === 'blob') return response.blob();
  if (responseType === 'text') return response.text();
  if (response.status === 204) return undefined;
  return responseIsJson(response) ? response.json() : response.text();
}

function createHttpError(status, payload) {
  const error = payload?.error;
  const detail = error?.message ?? payload?.message ?? (typeof error === 'string' ? error : '');
  return new ApiHttpError({
    status,
    code: error?.code || payload?.code || 'HTTP_ERROR',
    message: status < 500 && typeof detail === 'string' && detail.trim()
      ? detail : `Request failed with status ${status}.`,
    data: payload,
  });
}

export function createApiClient({ baseUrl = API_BASE_URL, fetchImpl = globalThis.fetch } = {}) {
  const trustedBaseUrl = normalizeApiBaseUrl(baseUrl);

  if (typeof fetchImpl !== 'function') {
    throw new TypeError('A Fetch implementation is required.');
  }

  function buildUrl(path) {
    assertApiPath(path);
    return `${trustedBaseUrl}${API_PREFIX}${path}`;
  }

  async function request(path, {
    method = 'GET',
    headers,
    json,
    body,
    accessToken,
    credentials = 'same-origin',
    csrf = false,
    signal,
    responseType = 'json',
  } = {}) {
    if (json !== undefined && body !== undefined) {
      throw new TypeError('Provide either json or body, not both.');
    }

    const requestHeaders = new Headers(headers);
    let requestBody = body;
    if (requestBody instanceof FormData) {
      requestHeaders.delete('content-type');
    }
    if (json !== undefined) {
      requestBody = JSON.stringify(json);
      if (!requestHeaders.has('content-type')) {
        requestHeaders.set('content-type', 'application/json');
      }
    }
    if (accessToken) requestHeaders.set('authorization', `Bearer ${accessToken}`);
    if (csrf) requestHeaders.set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE);

    const url = buildUrl(path);
    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: requestHeaders,
        body: requestBody,
        credentials,
        redirect: 'error',
        signal,
      });
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      throw new ApiNetworkError(error);
    }

    let payload;
    try {
      payload = await parseResponse(response, response.ok ? responseType : 'json');
    } catch (error) {
      if (!response.ok) throw createHttpError(response.status);
      throw new ApiResponseParseError({ status: response.status, cause: error });
    }
    if (!response.ok) throw createHttpError(response.status, payload);
    return payload;
  }

  return {
    request,
    get: (path, options) => request(path, { ...options, method: 'GET' }),
    post: (path, options) => request(path, { ...options, method: 'POST' }),
    put: (path, options) => request(path, { ...options, method: 'PUT' }),
    patch: (path, options) => request(path, { ...options, method: 'PATCH' }),
    delete: (path, options) => request(path, { ...options, method: 'DELETE' }),
  };
}

export const httpClient = createApiClient();
