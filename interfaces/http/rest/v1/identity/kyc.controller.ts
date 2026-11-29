import { Request, Response, NextFunction } from 'express';
import { GetKycStatusQueryHandler } from '../../../../../src/contexts/identity/application/slices/kyc/queries/get_kyc_status/handler';
import { ProcessKycWebhookCommandHandler } from '../../../../../src/contexts/identity/application/slices/kyc/commands/process_kyc_webhook/handler';
import { StartKycVerificationCommandHandler } from '../../../../../src/contexts/identity/application/slices/kyc/commands/start_kyc_verification/handler';
import { OAuth2AuthenticationError } from '../../../../../src/contexts/identity/domain/exceptions/oauth2/error';
import { DomainValidationError } from '../../../../../src/contexts/identity/domain/exceptions/user/error';
import { parseBodyWithSchema } from '../shared/caller_context';
import { ProcessKycWebhookSchema, StartKycSessionSchema } from './identity.schemas';

/**
 * REST Driver Controller: KycController (US-37)
 */
export class KycController {
  constructor(
    private readonly startSessionHandler: StartKycVerificationCommandHandler,
    private readonly processWebhookHandler: ProcessKycWebhookCommandHandler,
    private readonly getStatusHandler: GetKycStatusQueryHandler
  ) {}

  private requireAuth(req: Request, res: Response): { userId: string; tenantId: string } | null {
    if (!req.userId || !req.tenantId) {
      res.status(401).json({ error: 'unauthorized', message: 'Authentication required' });
      return null;
    }
    return { userId: req.userId, tenantId: req.tenantId };
  }

  private handleError(error: unknown, res: Response, next: NextFunction): void {
    if (error instanceof OAuth2AuthenticationError) {
      res.status(error.statusCode).json({
        error: error.errorCode,
        message: error.errorDescription,
      });
      return;
    }
    if (error instanceof DomainValidationError) {
      const status = (error as Error & { statusCode?: number }).statusCode ?? 400;
      res.status(status).json({
        error: status === 404 ? 'not_found' : 'validation_error',
        message: error.message,
      });
      return;
    }
    next(error);
  }

  public startSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = this.requireAuth(req, res);
      if (!auth) return;

      const body = parseBodyWithSchema(StartKycSessionSchema, req.body, res);
      if (!body) return;

      const result = await this.startSessionHandler.execute({
        userId: auth.userId,
        tenantId: auth.tenantId,
        level: body.level as Parameters<StartKycVerificationCommandHandler['execute']>[0]['level'],
        ip: req.ip,
      });

      res.status(201).json(result);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  public getStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = this.requireAuth(req, res);
      if (!auth) return;

      const result = await this.getStatusHandler.execute(auth.userId, auth.tenantId);
      res.status(200).json(result);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  private resolveRawWebhookBody(req: Request): string {
    const rawCandidate = (req as Request & { rawBody?: string }).rawBody;
    return typeof rawCandidate === 'string' ? rawCandidate : JSON.stringify(req.body ?? {});
  }

  private buildWebhookCommand(
    req: Request,
    body: ReturnType<typeof ProcessKycWebhookSchema.parse>
  ) {
    const bodyTenant = body.tenantId ?? body.tenant_id ?? '';
    return {
      tenantId: req.tenantId ?? bodyTenant,
      providerRef: body.providerRef ?? body.provider_ref ?? '',
      verdict: (body.verdict ?? body.status) as Parameters<
        ProcessKycWebhookCommandHandler['execute']
      >[0]['verdict'],
      expiresAt: body.expiresAt ?? body.expires_at ?? null,
      rawBody: this.resolveRawWebhookBody(req),
      signatureHeader: req.headers['x-kyc-signature'] as string | undefined,
      ip: req.ip,
    };
  }

  public handleWebhookResult = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const body = parseBodyWithSchema(ProcessKycWebhookSchema, req.body, res);
      if (!body) return;

      const result = await this.processWebhookHandler.execute(this.buildWebhookCommand(req, body));
      res.status(200).json(result);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };
}
