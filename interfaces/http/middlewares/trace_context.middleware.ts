import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { TraceContext } from '../../../src/contexts/shared/domain/tracing/trace_context';
import { CorrelationContextStorage } from '../../../src/contexts/shared/infrastructure/tracing/correlation_context_storage';

declare global {
  namespace Express {
    interface Request {
      traceContext?: TraceContext;
    }
  }
}

function readTrimmedHeader(req: Request, headerName: string): string | undefined {
  const value = req.headers[headerName];
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  return undefined;
}

function resolveTraceContext(
  incomingTraceparent: string | undefined,
  requestId: string,
  correlationId: string
): TraceContext {
  if (incomingTraceparent && TraceContext.isValidW3C(incomingTraceparent)) {
    try {
      return TraceContext.fromW3C(incomingTraceparent, requestId, correlationId);
    } catch {
      return TraceContext.createNew(requestId, correlationId);
    }
  }
  return TraceContext.createNew(requestId, correlationId);
}

/**
 * Distributed Tracing & Correlation Middleware (US-20).
 * Implements W3C Trace Context (Recommendation 2021) and RFC 7230/7231 (X-Request-ID).
 * Injects TraceContext into the request, decorates response headers, and executes downstream handlers
 * inside the asynchronous isolation scope of CorrelationContextStorage.
 */
export function traceContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingTraceparent =
    (req.headers['traceparent'] as string) ||
    (req.headers['x-traceparent'] as string) ||
    undefined;

  const requestId = readTrimmedHeader(req, 'x-request-id') || randomUUID();
  const correlationId = readTrimmedHeader(req, 'x-correlation-id') || requestId;
  const traceContext = resolveTraceContext(incomingTraceparent, requestId, correlationId);

  req.traceContext = traceContext;
  req.headers['x-request-id'] = requestId;
  req.headers['x-correlation-id'] = correlationId;

  res.setHeader('X-Request-ID', requestId);
  res.setHeader('X-Correlation-ID', correlationId);
  res.setHeader('traceparent', traceContext.toTraceparent());

  CorrelationContextStorage.run(traceContext, () => {
    next();
  });
}
