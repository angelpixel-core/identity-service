import type { Request, Response, NextFunction } from 'express';
import type { GetSecretsStatusQueryHandler } from '../../../../../src/contexts/identity/application/slices/governance_security/queries/get_secrets_status/handler';
import type { RotateSigningKeyCommandHandler } from '../../../../../src/contexts/identity/application/slices/governance_security/commands/rotate_signing_key/handler';
import type { RotateDbCredentialsCommandHandler } from '../../../../../src/contexts/identity/application/slices/governance_security/commands/rotate_db_credentials/handler';
import { parseBodyWithSchema } from '../shared/caller_context';
import { extractRequestTrace } from '../shared/request_trace';
import { RotateDbCredentialsSchema, RotateSigningKeySchema } from './secrets.schemas';

export interface SecretsControllerDeps {
  readonly getSecretsStatusHandler: GetSecretsStatusQueryHandler;
  readonly rotateSigningKeyHandler: RotateSigningKeyCommandHandler;
  readonly rotateDbCredentialsHandler: RotateDbCredentialsCommandHandler;
}

/**
 * REST Driver Controller: SecretsController (US-16 & ADR-0009)
 * Delega las operaciones de inspección y rotación en caliente sin downtime
 * hacia los handlers de aplicación, protegidas por Root Tenant ('system').
 */
export class SecretsController {
  constructor(private readonly deps: SecretsControllerDeps) {}

  public getStatus = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = await this.deps.getSecretsStatusHandler.execute();
      res.status(200).json(payload);
    } catch (error) {
      next(error);
    }
  };

  public rotateSigningKey = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = parseBodyWithSchema(RotateSigningKeySchema, req.body, res);
      if (!payload) return;

      const { requestId, correlationId } = extractRequestTrace(req);
      const result = await this.deps.rotateSigningKeyHandler.execute({
        keyId: payload.keyId,
        gracePeriodMs: payload.gracePeriodMs,
        actorUserId: req.userId,
        ip: req.ip,
        requestId,
        correlationId,
      });

      res.status(result.statusCode).json(result.body);
    } catch (error) {
      next(error);
    }
  };

  public rotateDbCredentials = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = parseBodyWithSchema(RotateDbCredentialsSchema, req.body, res);
      if (!payload) return;

      const { requestId, correlationId } = extractRequestTrace(req);
      const result = await this.deps.rotateDbCredentialsHandler.execute({
        databaseUrl: payload.databaseUrl,
        actorUserId: req.userId,
        ip: req.ip,
        requestId,
        correlationId,
      });

      res.status(result.statusCode).json(result.body);
    } catch (error) {
      next(error);
    }
  };
}
