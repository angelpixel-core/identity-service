import { Request, Response, NextFunction } from 'express';
import { GetTenantPolicyQueryHandler } from '../../../../../src/contexts/identity/application/slices/tenants/queries/get_tenant_policy/handler';
import { UpsertTenantPolicyCommandHandler } from '../../../../../src/contexts/identity/application/slices/tenants/commands/upsert_tenant_policy/handler';
import { InvalidTenantPolicyError } from '../../../../../src/contexts/identity/domain/entities/tenant_policy/entity';
import { DomainValidationError } from '../../../../../src/contexts/identity/domain/exceptions/user/error';
import { OAuth2AuthenticationError } from '../../../../../src/contexts/identity/domain/exceptions/oauth2/error';
import { getCallerContext, paramStr, parseBodyWithSchema } from '../shared/caller_context';
import { UpsertTenantPolicySchema } from './tenants.schemas';

/**
 * REST Driver Controller: TenantPolicyController (US-30)
 */
export class TenantPolicyController {
  constructor(
    private readonly getPolicyHandler: GetTenantPolicyQueryHandler,
    private readonly upsertPolicyHandler: UpsertTenantPolicyCommandHandler
  ) {}

  private handleError(error: unknown, res: Response, next: NextFunction): void {
    if (error instanceof InvalidTenantPolicyError) {
      res.status(400).json({
        error: error.errorCode,
        message: error.message,
      });
      return;
    }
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

  public getPolicy = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tenantId, isRootOperator } = getCallerContext(req);
      const targetTenantId = paramStr(req.params.tenantId);

      const dto = await this.getPolicyHandler.execute({
        targetTenantId,
        callerTenantId: tenantId,
        isRootOperator,
      });

      res.status(200).json(dto);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  public upsertPolicy = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = parseBodyWithSchema(UpsertTenantPolicySchema, req.body, res);
      if (!body) return;

      const { tenantId, actorId, roles, isRootOperator } = getCallerContext(req);
      const targetTenantId = paramStr(req.params.tenantId);

      const dto = await this.upsertPolicyHandler.execute({
        targetTenantId,
        callerTenantId: tenantId,
        callerRoles: roles,
        isRootOperator,
        actorId,
        requiredAttributes: body.requiredAttributes ?? body.required_attributes,
        kycPolicy: (body.kycPolicy ?? body.kyc_policy) as Parameters<
          UpsertTenantPolicyCommandHandler['execute']
        >[0]['kycPolicy'],
        allowedAuthMethods: body.allowedAuthMethods ?? body.allowed_auth_methods,
      });

      res.status(200).json(dto);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };
}
