import { Request } from 'express';

export interface CallerContext {
  tenantId: string;
  userId?: string;
  actorId: string;
  roles: string[];
  isRootOperator: boolean;
}

/**
 * Extrae el contexto autenticado del solicitante desde la petición Express.
 */
export function getCallerContext(req: Request): CallerContext {
  const tenantId =
    req.tenantId || (req.headers['x-tenant-id'] as string | undefined) || 'acme-corp';
  const roles = Array.isArray(req.userRoles) ? req.userRoles : [];
  const isRootOperator =
    Boolean(req.isRootAdmin) || (tenantId === 'system' && roles.includes('superadmin'));
  return {
    tenantId,
    userId: req.userId,
    actorId: req.userId || 'unknown-actor',
    roles,
    isRootOperator,
  };
}

/**
 * Normaliza un parámetro de ruta Express (string | string[] | undefined) a string.
 */
export function paramStr(val: string | string[] | undefined): string {
  return (Array.isArray(val) ? val[0] : val) ?? '';
}
