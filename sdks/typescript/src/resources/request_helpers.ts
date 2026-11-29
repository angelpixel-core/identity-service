import { AuthContextParams, HttpResponse, HttpTransport, RequestOptions } from '../types/common';

export type HttpMethodName = 'get' | 'put' | 'patch' | 'delete';

/** Valida que el transporte implemente un método opcional y lo retorna enlazado. */
export function requireMethod<K extends HttpMethodName>(
  transport: HttpTransport,
  method: K
): NonNullable<HttpTransport[K]> {
  const fn = transport[method];
  if (!fn) {
    throw new Error(`El transporte HTTP actual no implementa el método ${method.toUpperCase()}`);
  }
  return fn.bind(transport) as NonNullable<HttpTransport[K]>;
}

/** Construye las cabeceras Authorization + x-tenant-id (más extras opcionales). */
export function buildAuthHeaders(
  params: AuthContextParams,
  options?: RequestOptions
): Record<string, string> {
  return {
    Authorization: `Bearer ${params.token}`,
    'x-tenant-id': params.tenantId,
    ...(options?.headers || {}),
  };
}

/** Opciones de petición con cabeceras autenticadas y timeout. */
export function authRequestOptions(
  params: AuthContextParams,
  options?: RequestOptions
): RequestOptions {
  return { headers: buildAuthHeaders(params, options), timeoutMs: options?.timeoutMs };
}

export function seg(value: string): string {
  return encodeURIComponent(value);
}

export async function unwrap<T>(promise: Promise<HttpResponse<T>>): Promise<T> {
  return (await promise).data;
}
