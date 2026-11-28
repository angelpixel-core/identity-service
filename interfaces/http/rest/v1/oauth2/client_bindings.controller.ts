import { Request, Response, NextFunction } from 'express';
import { ListClientTenantBindingsQueryHandler } from '../../../../../src/contexts/identity/application/slices/clients/queries/list_client_tenant_bindings/handler';
import { CreateClientTenantBindingCommandHandler } from '../../../../../src/contexts/identity/application/slices/clients/commands/create_client_tenant_binding/handler';
import { UpdateClientTenantBindingCommandHandler } from '../../../../../src/contexts/identity/application/slices/clients/commands/update_client_tenant_binding/handler';
import { RevokeClientTenantBindingCommandHandler } from '../../../../../src/contexts/identity/application/slices/clients/commands/revoke_client_tenant_binding/handler';
import { DomainValidationError } from '../../../../../src/contexts/identity/domain/exceptions/user/error';
import { OAuth2AuthenticationError } from '../../../../../src/contexts/identity/domain/exceptions/oauth2/error';

import { getCallerContext, paramStr } from '../shared/caller_context';

/**
 * REST Driver Controller: ClientBindingsController (US-29)
 * Gestiona bindings N:M Client <-> Tenant / Custom Domain y resolución pública /api/v1/auth/config.
 */
export class ClientBindingsController {
  constructor(
    private readonly listBindingsHandler: ListClientTenantBindingsQueryHandler,
    private readonly createBindingHandler: CreateClientTenantBindingCommandHandler,
    private readonly updateBindingHandler: UpdateClientTenantBindingCommandHandler,
    private readonly revokeBindingHandler: RevokeClientTenantBindingCommandHandler
  ) {}

  private handleError(error: unknown, res: Response, next: NextFunction): void {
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

  public listBindings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tenantId, isRootOperator } = getCallerContext(req);
      const bindings = await this.listBindingsHandler.execute({
        clientId: paramStr(req.params.clientId),
        callerTenantId: tenantId,
        isRootOperator,
      });
      res.status(200).json({ count: bindings.length, bindings });
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  private buildCreateBindingInput(req: Request) {
    const { tenantId, userId, isRootOperator } = getCallerContext(req);
    const body = req.body ?? {};
    return {
      clientId: paramStr(req.params.clientId),
      tenantId: body.tenantId ?? body.tenant_id ?? tenantId,
      callerTenantId: tenantId,
      isRootOperator,
      customDomain: body.customDomain ?? body.custom_domain ?? null,
      allowedRedirectUris: body.allowedRedirectUris ?? body.allowed_redirect_uris ?? [],
      allowedCorsOrigins: body.allowedCorsOrigins ?? body.allowed_cors_origins ?? [],
      actorUserId: userId,
    };
  }

  public createBinding = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const created = await this.createBindingHandler.execute(this.buildCreateBindingInput(req));
      res.status(201).json(created);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  public updateBinding = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tenantId, userId, isRootOperator } = getCallerContext(req);
      const body = req.body ?? {};
      const clientId = paramStr(req.params.clientId);
      const bindingId = paramStr(req.params.bindingId);

      const updated = await this.updateBindingHandler.execute({
        bindingId,
        clientId,
        callerTenantId: tenantId,
        isRootOperator,
        customDomain: body.customDomain ?? body.custom_domain,
        allowedRedirectUris: body.allowedRedirectUris ?? body.allowed_redirect_uris,
        allowedCorsOrigins: body.allowedCorsOrigins ?? body.allowed_cors_origins,
        isActive: body.isActive ?? body.is_active,
        actorUserId: userId,
      });

      res.status(200).json(updated);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  public revokeBinding = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tenantId, userId, isRootOperator } = getCallerContext(req);
      const clientId = paramStr(req.params.clientId);
      const bindingId = paramStr(req.params.bindingId);

      await this.revokeBindingHandler.execute({
        bindingId,
        clientId,
        callerTenantId: tenantId,
        isRootOperator,
        actorUserId: userId,
      });

      res.status(200).json({ revoked: true, bindingId });
    } catch (error) {
      this.handleError(error, res, next);
    }
  };
}
