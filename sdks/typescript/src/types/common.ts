/**
 * Abstracción de transporte HTTP para desacoplar el SDK del entorno de ejecución (Node.js fetch, Axios o Mock).
 */
export interface HttpResponse<T = unknown> {
  status: number;
  data: T;
  headers?: Record<string, string>;
}

/** Credenciales y contexto de tenant comunes a los endpoints autenticados. */
export interface AuthContextParams {
  token: string;
  tenantId: string;
}

export interface RequestOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export interface HttpTransport {
  get?: <T = unknown>(path: string, options?: RequestOptions) => Promise<HttpResponse<T>>;
  post: <T = unknown>(path: string, body?: unknown, options?: RequestOptions) => Promise<HttpResponse<T>>;
  put?: <T = unknown>(path: string, body?: unknown, options?: RequestOptions) => Promise<HttpResponse<T>>;
  patch?: <T = unknown>(path: string, body?: unknown, options?: RequestOptions) => Promise<HttpResponse<T>>;
  delete?: <T = unknown>(path: string, options?: RequestOptions) => Promise<HttpResponse<T>>;
}

