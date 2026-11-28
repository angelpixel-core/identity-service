import { Request, Response, NextFunction } from 'express';
import {
  AuthTokenClaims,
  TokenProviderPort,
} from '../../../src/contexts/identity/application/ports/security/token_provider_port';
import { SecurityAuditLoggerPort } from '../../../src/contexts/identity/application/ports/security/audit_logger_port';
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

function buildTenantBoundaryDescriptor(
  req: Request,
  claims: AuthTokenClaims,
  requestedTenantId: string,
  elevated: boolean
) {
  const baseMeta = { userId: claims.userId, path: req.originalUrl, method: req.method };
  if (elevated) {
    return {
      eventType: 'platform_operator_cross_tenant_action' as const,
      severity: 'WARN' as const,
      status: 'GRANTED_ELEVATED' as const,
      tenantId: requestedTenantId,
      compliance: { pciRequirement: '10.2.2', soc2Criteria: 'CC6.1', retentionCategory: 'AUDIT_IMMUTABLE' as const },
      action: 'platform_operator_cross_tenant_delegation',
      reason: 'PLATFORM_OPERATOR_CROSS_TENANT_ACTION',
      metadata: { ...baseMeta, operatorTenantId: claims.tenantId, targetTenantId: requestedTenantId },
    };
  }
  return {
    eventType: 'cross_tenant_violation' as const,
    severity: 'ALERT' as const,
    status: 'DENIED' as const,
    tenantId: claims.tenantId,
    compliance: { pciRequirement: '10.2.5', soc2Criteria: 'CC7.2', retentionCategory: 'AUDIT_IMMUTABLE' as const },
    action: 'cross_tenant_access_denied',
    reason: 'CROSS_TENANT_VIOLATION',
    metadata: { ...baseMeta, activeTenantId: claims.tenantId, attemptedTenantId: requestedTenantId },
  };
}

async function logTenantBoundaryEvent(
  auditLogger: SecurityAuditLoggerPort | undefined,
  req: Request,
  claims: AuthTokenClaims,
  requestedTenantId: string,
  elevated: boolean
): Promise<void> {
  if (!auditLogger) return;
  const descriptor = buildTenantBoundaryDescriptor(req, claims, requestedTenantId, elevated);
  await auditLogger.logEvent({
    ...descriptor,
    timestamp: new Date(),
    actor: { userId: claims.userId, type: 'USER', ip: req.ip },
    trace: extractTraceHeaders(req),
    ip: req.ip,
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
