import type { Request } from 'express';
import type { ClientValidationErrorCode } from '../../../../../src/contexts/identity/application/slices/clients/dtos/client_validation/dto';

/**
 * Mapa de traducción de códigos de error de aplicación a códigos de estado HTTP estándar OAuth2/OIDC.
 */
export function mapValidationErrorToHttpStatus(errorCode?: ClientValidationErrorCode): number {
  switch (errorCode) {
    case 'missing_client_id':
    case 'invalid_client_id':
      return 400;
    case 'client_deactivated':
      return 401;
    case 'unauthorized_client_origin':
      return 403;
    case 'client_not_found':
      return 404;
    default:
      return 400;
  }
}

function resolveHeaderOrRefererOrigin(req: Request): string | undefined {
  const bodyOrigin = req.body?.origin;
  if (typeof bodyOrigin === 'string' && bodyOrigin.trim().length > 0) {
    return bodyOrigin.trim();
  }
  if (typeof req.headers.origin === 'string') {
    return req.headers.origin;
  }
  if (!req.headers.referer) return undefined;
  try {
    return new URL(req.headers.referer).origin;
  } catch {
    return req.headers.referer;
  }
}

/**
 * Extrae el clientId y el origin desde los headers, body o query params de una petición Express.
 */
export function extractClientValidationParams(req: Request): {
  clientId?: string;
  origin?: string;
} {
  const clientId =
    (req.headers['x-client-id'] as string | undefined) ||
    req.body?.clientId ||
    (req.query?.client_id as string | undefined);

  return {
    clientId,
    origin: resolveHeaderOrRefererOrigin(req),
  };
}
