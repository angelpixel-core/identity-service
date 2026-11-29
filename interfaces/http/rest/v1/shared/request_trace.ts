import type { Request } from 'express';

export interface RequestTraceContext {
  readonly requestId?: string;
  readonly correlationId?: string;
}

/**
 * Extrae `requestId` y `correlationId` de forma tipada sin recurrir a casts `as any`.
 */
export function extractRequestTrace(req: Request): RequestTraceContext {
  const requestId =
    (req.headers && (req.headers['x-request-id'] as string | undefined)) ||
    (req as Request & { id?: string }).id;
  const correlationId =
    req.headers && (req.headers['x-correlation-id'] as string | undefined);
  return { requestId, correlationId };
}
