import { Request, Response, NextFunction } from 'express';
import {
  AuthTokenClaims,
  TokenProviderPort,
} from '../../../src/contexts/identity/application/ports/security/token_provider';
import { SecurityAuditLoggerPort } from '../../../src/contexts/identity/application/ports/security/audit_logger';
import { TenantId } from '../../../src/contexts/identity/domain/value_objects/tenant_id/value';

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userRoles?: string[];
      isRootAdmin?: boolean;
    }
  }
}

type BearerExtraction = { ok: true; token: string } | { ok: false; error: string };

function extractBearerToken(authHeader: string | undefined): BearerExtraction {
  if (!authHeader) {
    return { ok: false, error: 'Missing Authorization header' };
  }
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    return {
      ok: false,
      error: 'Invalid Authorization header format. Expected "Bearer <token>"',
    };
  }
  return { ok: true, token: parts[1] };
}

function isRootSuperadminClaims(claims: AuthTokenClaims): boolean {
  return (
    claims.tenantId === TenantId.ROOT_TENANT_ID &&
    Array.isArray(claims.roles) &&
    claims.roles.includes('superadmin')
  );
}

function extractTraceHeaders(req: Request): { requestId?: string; correlationId?: string } {
  const requestId =
    (req.headers && (req.headers['x-request-id'] as string | undefined)) ||
    (req as Request & { id?: string }).id;
  const correlationId = req.headers && (req.headers['x-correlation-id'] as string | undefined);
  return { requestId, correlationId };
}

async function logTenantBoundaryEvent(
  auditLogger: SecurityAuditLoggerPort | undefined,
  req: Request,
  claims: AuthTokenClaims,
  requestedTenantId: string,
  elevated: boolean
): Promise<void> {
  if (!auditLogger) {
    return;
  }
  await auditLogger.logEvent({
    eventType: elevated
      ? 'platform_operator_cross_tenant_action'
      : 'cross_tenant_violation',
    severity: elevated ? 'WARN' : 'ALERT',
    status: elevated ? 'GRANTED_ELEVATED' : 'DENIED',
    timestamp: new Date(),
    tenantId: elevated ? requestedTenantId : claims.tenantId,
    actor: { userId: claims.userId, type: 'USER', ip: req.ip },
    trace: extractTraceHeaders(req),
    compliance: {
      pciRequirement: elevated ? '10.2.2' : '10.2.5',
      soc2Criteria: elevated ? 'CC6.1' : 'CC7.2',
      retentionCategory: 'AUDIT_IMMUTABLE',
    },
    action: elevated
      ? 'platform_operator_cross_tenant_delegation'
      : 'cross_tenant_access_denied',
    ip: req.ip,
    reason: elevated ? 'PLATFORM_OPERATOR_CROSS_TENANT_ACTION' : 'CROSS_TENANT_VIOLATION',
    metadata: elevated
      ? {
          operatorTenantId: claims.tenantId,
          targetTenantId: requestedTenantId,
          userId: claims.userId,
          path: req.originalUrl,
          method: req.method,
        }
      : {
          activeTenantId: claims.tenantId,
          attemptedTenantId: requestedTenantId,
          userId: claims.userId,
          path: req.originalUrl,
          method: req.method,
        },
  });
}

async function authorizeTenantMatch(
  req: Request,
  claims: AuthTokenClaims,
  isRootSuperadmin: boolean,
  auditLogger?: SecurityAuditLoggerPort
): Promise<boolean> {
  if (!req.tenantId || !claims.tenantId || req.tenantId === claims.tenantId) {
    return true;
  }
  await logTenantBoundaryEvent(auditLogger, req, claims, req.tenantId, isRootSuperadmin);
  return isRootSuperadmin;
}

/**
 * Middleware factory de autenticación JWT.
 * Inspecciona el encabezado 'Authorization: Bearer <token>', valida la firma y vigencia,
 * y asegura que el token coincida con el contexto de Tenant activo.
 */
export function createAuthMiddleware(
  tokenProvider: TokenProviderPort,
  auditLogger?: SecurityAuditLoggerPort
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const parsed = extractBearerToken(req.headers['authorization']);
    if (!parsed.ok) {
      res.status(401).json({ error: parsed.error });
      return;
    }

    try {
      const claims = await tokenProvider.verifyToken(parsed.token);
      const isRootSuperadmin = isRootSuperadminClaims(claims);
      const allowed = await authorizeTenantMatch(req, claims, isRootSuperadmin, auditLogger);

      if (!allowed) {
        res.status(403).json({
          error: 'Forbidden: Token does not belong to the requested tenant context',
        });
        return;
      }

      req.userId = claims.userId;
      req.userRoles = claims.roles || [];
      req.isRootAdmin = isRootSuperadmin;
      if (!req.tenantId) {
        req.tenantId = claims.tenantId;
      }

      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}
