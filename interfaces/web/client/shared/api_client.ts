export interface ApiTraceMetadata {
  readonly traceparent: string | null;
  readonly requestId: string | null;
  readonly correlationId: string | null;
}

export interface ApiResponseHeaders {
  readonly etag: string | null;
  readonly cacheControl: string | null;
}

export interface ApiRequestOptions {
  readonly method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  readonly token?: string;
  readonly tenantId?: string;
  readonly traceparent?: string;
  readonly requestId?: string;
  readonly correlationId?: string;
  readonly body?: unknown;
  readonly headers?: Record<string, string>;
}

export interface ApiStreamRequestOptions extends ApiRequestOptions {
  readonly signal?: AbortSignal;
}

export interface ApiResponse<T = unknown> {
  readonly ok: boolean;
  readonly status: number;
  readonly data: T;
  readonly trace: ApiTraceMetadata;
  readonly headers?: ApiResponseHeaders;
  readonly latencyMs: number;
}

function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(16).slice(2, 10)}`;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * Construye cabeceras HTTP estándar con correlación W3C y contexto tenant.
 */
export function buildApiHeaders(
  options: ApiRequestOptions = {},
  defaultAccept: string = 'application/json'
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: defaultAccept,
    'X-Request-ID': options.requestId ?? generateRequestId(),
    ...(options.headers ?? {}),
  };

  const optionalPairs: ReadonlyArray<[string, string | undefined]> = [
    ['Authorization', options.token ? `Bearer ${options.token}` : undefined],
    ['X-Tenant-ID', options.tenantId],
    ['traceparent', options.traceparent],
    ['X-Correlation-ID', options.correlationId],
  ];
  for (const [key, value] of optionalPairs) {
    if (value) {
      headers[key] = value;
    }
  }
  return headers;
}

async function extractApiResponseData<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type') || '';
  return (
    contentType.includes('application/json') ? await response.json() : await response.text()
  ) as T;
}

function extractTraceMetadata(response: Response): ApiTraceMetadata {
  return {
    traceparent: response.headers.get('traceparent'),
    requestId: response.headers.get('x-request-id'),
    correlationId: response.headers.get('x-correlation-id'),
  };
}

function extractResponseHeaders(response: Response): ApiResponseHeaders {
  return {
    etag: response.headers.get('etag'),
    cacheControl: response.headers.get('cache-control'),
  };
}

/**
 * Adaptador HTTP compartido para las superficies /auth, /tenant y /platform (US-23 & US-20).
 * Inyecta X-Request-ID y extrae traceparent / X-Request-ID / X-Correlation-ID y ETag de respuesta.
 */
export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<ApiResponse<T>> {
  const method = options.method ?? 'GET';
  const headers = buildApiHeaders(options);

  let bodyPayload: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    bodyPayload = JSON.stringify(options.body);
  }

  const start = nowMs();
  const response = await fetch(path, {
    method,
    headers,
    body: bodyPayload,
  });
  const latencyMs = Math.max(0, Math.round(nowMs() - start));

  return {
    ok: response.ok,
    status: response.status,
    data: await extractApiResponseData<T>(response),
    trace: extractTraceMetadata(response),
    headers: extractResponseHeaders(response),
    latencyMs,
  };
}

/**
 * Abre una petición streaming (SSE) propagando cabeceras W3C y AbortSignal.
 */
export async function apiStreamRequest(
  path: string,
  options: ApiStreamRequestOptions = {}
): Promise<Response> {
  const headers = buildApiHeaders(options, 'text/event-stream');
  return fetch(path, {
    method: options.method ?? 'GET',
    headers,
    signal: options.signal,
  });
}
