import { Request, Response, NextFunction, RequestHandler } from 'express';
import { MetricsPort } from '@shared/domain/telemetry/metrics_port';
import { RouteNormalizer } from '@shared/domain/telemetry/metric_types';

const STATUS_ERROR_TYPES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
};

/**
 * Maps standard HTTP error status codes to canonical error type identifiers.
 */
function inferErrorType(statusCode: number, customErrorType?: unknown): string {
  if (typeof customErrorType === 'string' && customErrorType.trim().length > 0) {
    return customErrorType.trim();
  }
  return STATUS_ERROR_TYPES[statusCode] ?? (statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'CLIENT_ERROR');
}

function resolveNormalizedRoute(req: Request): string {
  const routePathRaw = req.route?.path;
  const routePath = Array.isArray(routePathRaw)
    ? routePathRaw.find((p) => typeof p === 'string' && p === req.path) || routePathRaw[0] || req.path
    : routePathRaw;
  const rawRoute = req.baseUrl
    ? `${req.baseUrl}${routePath || req.path || ''}`
    : routePath || req.path || '/';
  return RouteNormalizer.normalize(rawRoute);
}

function resolveTenantId(req: Request): string | undefined {
  const rawTenantId = (req as Request & { tenantId?: unknown }).tenantId || req.headers['x-tenant-id'];
  return typeof rawTenantId === 'string' && rawTenantId.trim().length > 0
    ? rawTenantId.trim()
    : undefined;
}

/**
 * Creates an Express HTTP middleware that records Google SRE Golden Signals
 * (Traffic, Latency, Errors) via the hexagonal MetricsPort (US-21).
 *
 * Implements anti-cardinality protection using RouteNormalizer and measures
 * sub-millisecond execution duration using process.hrtime.bigint().
 */
export function createMetricsMiddleware(metricsPort: MetricsPort): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const startTime = process.hrtime.bigint();
    let recorded = false;

    const recordMetrics = (): void => {
      if (recorded) {
        return;
      }
      recorded = true;

      const diffNs = process.hrtime.bigint() - startTime;
      const durationSeconds = Number(diffNs) / 1_000_000_000;
      const normalizedRoute = resolveNormalizedRoute(req);
      const tenantId = resolveTenantId(req);
      const statusCode = res.statusCode || 200;
      const method = req.method ? req.method.toUpperCase() : 'UNKNOWN';

      metricsPort.recordHttpRequest(durationSeconds, {
        method,
        route: normalizedRoute,
        statusCode,
        ...(tenantId ? { tenantId } : {}),
      });

      if (statusCode >= 400) {
        const errorType = inferErrorType(
          statusCode,
          res.locals?.errorType || res.locals?.errorCode
        );

        metricsPort.recordHttpError({
          method,
          route: normalizedRoute,
          statusCode,
          errorType,
          ...(tenantId ? { tenantId } : {}),
        });
      }
    };

    res.once('finish', recordMetrics);
    res.once('close', recordMetrics);

    next();
  };
}
