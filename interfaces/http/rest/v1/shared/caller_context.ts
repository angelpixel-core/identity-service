import { Request, Response } from 'express';
import type { ZodType } from 'zod';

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

/**
 * Valida un payload HTTP contra un esquema Zod y emite 400 validation_error si falla.
 */
export function parseBodyWithSchema<T>(
  schema: ZodType<T>,
  rawBody: unknown,
  res: Response
): T | null {
  const parsed = schema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    res.status(400).json({
      error: 'validation_error',
      message: firstIssue ? firstIssue.message : 'Invalid request payload',
      details: parsed.error.issues,
    });
    return null;
  }
  return parsed.data;
}
