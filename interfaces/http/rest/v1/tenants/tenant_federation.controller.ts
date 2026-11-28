import { NextFunction, Request, Response } from 'express';
import { RegisterTenantFederatedProviderCommandHandler } from '../../../../../src/contexts/identity/application/slices/federation/commands/register_tenant_federated_provider/handler';
import { RemoveTenantFederatedProviderCommandHandler } from '../../../../../src/contexts/identity/application/slices/federation/commands/remove_tenant_federated_provider/handler';
import { ListTenantFederatedProvidersQueryHandler } from '../../../../../src/contexts/identity/application/slices/federation/queries/list_tenant_federated_providers/handler';
import { OAuth2AuthenticationError } from '../../../../../src/contexts/identity/domain/exceptions/oauth2/error';
import { DomainValidationError } from '../../../../../src/contexts/identity/domain/exceptions/user/error';
import { getCallerContext, paramStr, parseBodyWithSchema } from '../shared/caller_context';
import { UpsertTenantFederatedProviderSchema } from './tenants.schemas';

/**
 * REST Driver Controller: TenantFederationController (US-33)
 */
export class TenantFederationController {
  constructor(
    private readonly listProvidersHandler: ListTenantFederatedProvidersQueryHandler,
    private readonly registerProviderHandler: RegisterTenantFederatedProviderCommandHandler,
    private readonly removeProviderHandler: RemoveTenantFederatedProviderCommandHandler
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
      res.status(400).json({
        error: 'validation_error',
        message: error.message,
      });
      return;
    }
    next(error);
  }

  public listProviders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const targetTenantId = paramStr(req.params.tenantId);
      const caller = getCallerContext(req);
      const providers = await this.listProvidersHandler.execute({
        targetTenantId,
        callerTenantId: caller.tenantId,
        isRootOperator: caller.isRootOperator,
      });
      res.status(200).json({
        tenantId: targetTenantId,
        count: providers.length,
        providers,
      });
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  public upsertProvider = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const body = parseBodyWithSchema(UpsertTenantFederatedProviderSchema, req.body, res);
      if (!body) return;

      const targetTenantId = paramStr(req.params.tenantId);
      const caller = getCallerContext(req);

      const result = await this.registerProviderHandler.execute({
        targetTenantId,
        callerTenantId: caller.tenantId,
        callerRoles: caller.roles,
        isRootOperator: caller.isRootOperator,
        actorId: caller.actorId,
        providerKey: body.providerKey,
        displayName: body.displayName,
        protocol: body.protocol,
        issuerUrl: body.issuerUrl,
        authorizationEndpoint: body.authorizationEndpoint ?? null,
        tokenEndpoint: body.tokenEndpoint ?? null,
        jwksUri: body.jwksUri ?? null,
        clientId: body.clientId,
        clientSecret: body.clientSecret,
        scopes: body.scopes,
        enabled: body.enabled,
      });

      res.status(result.created ? 201 : 200).json(result.provider);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  public removeProvider = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const targetTenantId = paramStr(req.params.tenantId);
      const providerKey = paramStr(req.params.providerKey);
      const caller = getCallerContext(req);
      const result = await this.removeProviderHandler.execute({
        targetTenantId,
        callerTenantId: caller.tenantId,
        callerRoles: caller.roles,
        isRootOperator: caller.isRootOperator,
        actorId: caller.actorId,
        providerKey,
      });

      if (!result.removed) {
        res.status(404).json({
          error: 'provider_not_found',
          message: `Federated provider "${result.providerKey}" not found for tenant "${targetTenantId}"`,
        });
        return;
      }

      res.status(200).json(result);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };
}
