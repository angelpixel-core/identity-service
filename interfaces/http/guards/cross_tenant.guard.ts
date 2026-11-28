import { Request, Response, NextFunction } from 'express';
import { SecurityAuditLoggerPort } from '../../../src/contexts/identity/application/ports/security/audit_logger_port';
import { TenantId } from '../../../src/contexts/identity/domain/value_objects/tenant_id/value';

function readTrimmedString(value: unknown): string | undefined {
  return typeof value === 'string' ? value.trim() : undefined;
}

function extractAttemptedTenantId(req: Request): string | undefined {
  return (
    readTrimmedString(req.body?.tenantId) ||
    readTrimmedString(req.params?.tenantId) ||
    readTrimmedString(req.query?.tenantId)
  );
}

function isRootSuperadminActor(req: Request, activeTenantId: string): boolean {
  const isRootScope =
    req.isRootAdmin === true || activeTenantId === TenantId.ROOT_TENANT_ID;
  return isRootScope && Boolean(req.userRoles?.includes('superadmin'));
}

function extractGuardTrace(req: Request): { requestId?: string; correlationId?: string } {
  const requestId =
    (req.headers && (req.headers['x-request-id'] as string | undefined)) ||
    (req as Request & { id?: string }).id;
  const correlationId = req.headers && (req.headers['x-correlation-id'] as string | undefined);
  return { requestId, correlationId };
}

function buildCrossTenantDescriptor(
  req: Request,
  activeTenantId: string,
  attemptedTenantId: string,
  elevated: boolean
) {
  const baseMeta = { userId: req.userId, path: req.originalUrl, method: req.method };
  if (elevated) {
    return {
      eventType: 'platform_operator_cross_tenant_action' as const,
      severity: 'WARN' as const,
      status: 'GRANTED_ELEVATED' as const,
      tenantId: attemptedTenantId,
      compliance: { pciRequirement: '10.2.2', soc2Criteria: 'CC6.1', retentionCategory: 'AUDIT_IMMUTABLE' as const },
      action: 'platform_operator_cross_tenant_delegation',
      reason: 'PLATFORM_OPERATOR_CROSS_TENANT_ACTION',
      metadata: { ...baseMeta, operatorTenantId: TenantId.ROOT_TENANT_ID, targetTenantId: attemptedTenantId },
    };
  }
  return {
    eventType: 'cross_tenant_violation' as const,
    severity: 'ALERT' as const,
    status: 'DENIED' as const,
    tenantId: activeTenantId,
    compliance: { pciRequirement: '10.2.5', soc2Criteria: 'CC7.2', retentionCategory: 'AUDIT_IMMUTABLE' as const },
    action: 'cross_tenant_access_denied',
    reason: 'CROSS_TENANT_VIOLATION',
    metadata: { ...baseMeta, activeTenantId, attemptedTenantId },
  };
}

async function logCrossTenantEvent(
  auditLogger: SecurityAuditLoggerPort | undefined,
  req: Request,
  activeTenantId: string,
  attemptedTenantId: string,
  elevated: boolean
): Promise<void> {
  if (!auditLogger) return;
  const descriptor = buildCrossTenantDescriptor(req, activeTenantId, attemptedTenantId, elevated);
  await auditLogger.logEvent({
    ...descriptor,
    timestamp: new Date(),
    actor: { userId: req.userId, type: 'USER', ip: req.ip },
    trace: extractGuardTrace(req),
    ip: req.ip,
  });
}

/**
 * Guard Zero-Trust & Security Audit Logger (US-06, ADR-0005 & ADR-0009).
 * Detecta intentos de mutación o lectura cross-tenant comparando el tenantId
 * autenticado en el token JWT con parámetros de URL, query o body.
 */
export function createCrossTenantGuard(auditLogger?: SecurityAuditLoggerPort) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const activeTenantId = req.tenantId;
    if (!activeTenantId) {
      next();
      return;
    }

    const attemptedTenantId = extractAttemptedTenantId(req);
    if (!attemptedTenantId || attemptedTenantId === activeTenantId) {
      next();
      return;
    }

    const elevated = isRootSuperadminActor(req, activeTenantId);
    await logCrossTenantEvent(auditLogger, req, activeTenantId, attemptedTenantId, elevated);

    if (elevated) {
      next();
      return;
    }

    res.status(403).json({
      error: 'Forbidden: Cross-tenant access violation detected',
    });
  };
}
