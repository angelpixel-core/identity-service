import { Request, Response, NextFunction } from 'express';
import { ValidateClientOriginQueryHandler } from '../../../../../src/contexts/identity/application/slices/clients/queries/validate_client_origin/handler';
import { ListClientsQueryHandler } from '../../../../../src/contexts/identity/application/slices/clients/queries/list_clients/handler';
import {
  ClientValidationErrorCode,
  ClientValidationResultDTO,
} from '../../../../../src/contexts/identity/application/slices/clients/dtos/client_validation/dto';
import { RegisterClientCommandHandler } from '../../../../../src/contexts/identity/application/slices/clients/commands/register_client/handler';
import { UpdateClientCommandHandler } from '../../../../../src/contexts/identity/application/slices/clients/commands/update_client/handler';
import { RotateClientSecretCommandHandler } from '../../../../../src/contexts/identity/application/slices/clients/commands/rotate_client_secret/handler';
import { DomainValidationError } from '../../../../../src/contexts/identity/domain/exceptions/user/error';
import { OAuth2AuthenticationError } from '../../../../../src/contexts/identity/domain/exceptions/oauth2/error';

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

import { getCallerContext } from '../shared/caller_context';

/**
 * REST Driver Controller: OAuth2ClientController
 * Gestiona las peticiones HTTP vinculadas al registro, ciclo de vida, rotación de secretos y validación de clientes OAuth2/OIDC.
 */
export class OAuth2ClientController {
  constructor(
    private readonly validateClientOriginHandler: ValidateClientOriginQueryHandler,
    private readonly listClientsHandler?: ListClientsQueryHandler,
    private readonly registerClientHandler?: RegisterClientCommandHandler,
    private readonly updateClientHandler?: UpdateClientCommandHandler,
    private readonly rotateClientSecretHandler?: RotateClientSecretCommandHandler
  ) {}

  private handleControllerError(error: unknown, res: Response, next: NextFunction): void {
    if (error instanceof OAuth2AuthenticationError) {
      res.status(error.statusCode).json({
        error: error.errorCode,
        error_description: error.errorDescription,
        message: error.errorDescription,
      });
      return;
    }

    if (error instanceof DomainValidationError) {
      const status = (error as Error & { statusCode?: number }).statusCode ?? 400;
      res.status(status).json({
        error: status === 404 ? 'not_found' : status === 409 ? 'conflict' : 'validation_error',
        message: error.message,
      });
      return;
    }

    next(error);
  }

  public listClients = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { tenantId, isRootOperator } = getCallerContext(req);
      const safeClients = this.listClientsHandler
        ? await this.listClientsHandler.execute({
            tenantId,
            isRootOperator,
            hasExplicitTenantHeader: Boolean(req.headers['x-tenant-id']),
          })
        : [];

      res.status(200).json({
        count: safeClients.length,
        clients: safeClients,
      });
    } catch (error) {
      next(error);
    }
  };

  private resolveRegisterTargetTenant(
    body: Record<string, unknown>,
    callerTenantId: string,
    isRootOperator: boolean
  ): string {
    const requestedTenant = body.tenantId;
    if (isRootOperator && typeof requestedTenant === 'string' && requestedTenant.trim().length > 0) {
      return requestedTenant.trim();
    }
    return callerTenantId;
  }

  private pickBodyField<T = any>(
    body: Record<string, any>,
    camelKey: string,
    snakeKey: string,
    fallback?: T
  ): T {
    return body[camelKey] ?? body[snakeKey] ?? (fallback as T);
  }

  private buildRegisterClientCommand(req: Request) {
    const { tenantId, userId, isRootOperator } = getCallerContext(req);
    const body = (req.body ?? {}) as Record<string, any>;
    return {
      tenantId: this.resolveRegisterTargetTenant(body, tenantId, isRootOperator),
      clientId: this.pickBodyField(body, 'clientId', 'client_id'),
      clientName: this.pickBodyField(body, 'clientName', 'client_name'),
      clientType: this.pickBodyField(body, 'clientType', 'client_type'),
      clientProfile: this.pickBodyField(body, 'clientProfile', 'client_profile'),
      allowedOrigins: this.pickBodyField(body, 'allowedOrigins', 'allowed_origins', []),
      redirectUris: this.pickBodyField(body, 'redirectUris', 'redirect_uris', []),
      allowedGrantTypes: this.pickBodyField(body, 'allowedGrantTypes', 'allowed_grant_types'),
      scopes: body.scopes,
      actorUserId: userId,
    };
  }

  public registerClient = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!this.registerClientHandler) {
        res.status(501).json({ error: 'not_implemented', message: 'RegisterClientCommandHandler is not configured' });
        return;
      }

      const result = await this.registerClientHandler.execute(this.buildRegisterClientCommand(req));
      res.status(201).json(result);
    } catch (error) {
      this.handleControllerError(error, res, next);
    }
  };

  public updateClient = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!this.updateClientHandler) {
        res.status(501).json({ error: 'not_implemented', message: 'UpdateClientCommandHandler is not configured' });
        return;
      }

      const { tenantId, userId, isRootOperator } = getCallerContext(req);
      const body = req.body ?? {};
      const rawClientId =
        (Array.isArray(req.params.clientId) ? req.params.clientId[0] : req.params.clientId) ?? '';

      const result = await this.updateClientHandler.execute({
        tenantId,
        clientId: rawClientId,
        isRootOperator,
        clientName: body.clientName ?? body.client_name,
        allowedOrigins: body.allowedOrigins ?? body.allowed_origins,
        redirectUris: body.redirectUris ?? body.redirect_uris,
        allowedGrantTypes: body.allowedGrantTypes ?? body.allowed_grant_types,
        scopes: body.scopes,
        status: body.status,
        actorUserId: userId,
      });

      res.status(200).json(result);
    } catch (error) {
      this.handleControllerError(error, res, next);
    }
  };

  public rotateClientSecret = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!this.rotateClientSecretHandler) {
        res.status(501).json({ error: 'not_implemented', message: 'RotateClientSecretCommandHandler is not configured' });
        return;
      }

      const { tenantId, userId, isRootOperator } = getCallerContext(req);
      const body = req.body ?? {};
      const rawClientId =
        (Array.isArray(req.params.clientId) ? req.params.clientId[0] : req.params.clientId) ?? '';
      const rawGrace = body.gracePeriodSeconds ?? body.grace_period_seconds;

      const result = await this.rotateClientSecretHandler.execute({
        tenantId,
        clientId: rawClientId,
        gracePeriodSeconds: rawGrace !== undefined ? Number(rawGrace) : 0,
        isRootOperator,
        actorUserId: userId,
      });

      res.status(200).json(result);
    } catch (error) {
      this.handleControllerError(error, res, next);
    }
  };

  public validateClientOrigin = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const preValidated = (req as Request & { clientValidation?: ClientValidationResultDTO })
        .clientValidation;

      const result =
        preValidated ??
        (await this.validateClientOriginHandler.execute(extractClientValidationParams(req)));

      if (!result.authorized) {
        const status = mapValidationErrorToHttpStatus(result.errorCode);
        res.status(status).json({
          error: result.errorCode ?? 'client_validation_failed',
          message: result.message ?? 'Client origin validation failed.',
        });
        return;
      }

      res.status(200).json({
        authorized: true,
        clientId: result.clientId,
        clientName: result.clientName,
        clientType: result.clientType,
        allowedOrigins: result.allowedOrigins,
        scopes: result.scopes,
      });
    } catch (error) {
      next(error);
    }
  };
}

