import { Request, Response, NextFunction } from 'express';
import { BeginPasskeyRegistrationCommandHandler } from '../../../../../src/contexts/identity/application/slices/passkeys/commands/begin_passkey_registration/handler';
import { VerifyPasskeyRegistrationCommandHandler } from '../../../../../src/contexts/identity/application/slices/passkeys/commands/verify_passkey_registration/handler';
import { RevokePasskeyCommandHandler } from '../../../../../src/contexts/identity/application/slices/passkeys/commands/revoke_passkey/handler';
import { ListPasskeysQueryHandler } from '../../../../../src/contexts/identity/application/slices/passkeys/queries/list_passkeys/handler';
import { BeginPasskeyAuthenticationCommandHandler } from '../../../../../src/contexts/identity/application/slices/passkeys/commands/begin_passkey_authentication/handler';
import { VerifyPasskeyAuthenticationCommandHandler } from '../../../../../src/contexts/identity/application/slices/passkeys/commands/verify_passkey_authentication/handler';
import { OAuth2AuthenticationError } from '../../../../../src/contexts/identity/domain/exceptions/oauth2/error';
import { DomainValidationError } from '../../../../../src/contexts/identity/domain/exceptions/user/error';
import { paramStr, parseBodyWithSchema } from '../shared/caller_context';
import {
  BeginPasskeyAuthenticationSchema,
  BeginPasskeyRegistrationSchema,
  VerifyPasskeyAuthenticationSchema,
  VerifyPasskeyRegistrationSchema,
} from './identity.schemas';

/**
 * REST Driver Controller: PasskeyController (US-35)
 */
export class PasskeyController {
  constructor(
    private readonly beginRegistrationHandler: BeginPasskeyRegistrationCommandHandler,
    private readonly verifyRegistrationHandler: VerifyPasskeyRegistrationCommandHandler,
    private readonly listPasskeysHandler: ListPasskeysQueryHandler,
    private readonly revokePasskeyHandler: RevokePasskeyCommandHandler,
    private readonly beginAuthenticationHandler?: BeginPasskeyAuthenticationCommandHandler,
    private readonly verifyAuthenticationHandler?: VerifyPasskeyAuthenticationCommandHandler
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

  public beginRegistration = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const auth = this.requireAuth(req, res);
      if (!auth) return;

      const body = parseBodyWithSchema(BeginPasskeyRegistrationSchema, req.body, res);
      if (!body) return;

      const options = await this.beginRegistrationHandler.execute({
        userId: auth.userId,
        email: body.email ?? auth.userId,
        tenantId: auth.tenantId,
        clientId: body.clientId ?? body.client_id,
        origin: (req.headers.origin as string | undefined) || undefined,
        ip: req.ip,
      });

      res.status(200).json(options);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  public verifyRegistration = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const auth = this.requireAuth(req, res);
      if (!auth) return;

      const body = parseBodyWithSchema(VerifyPasskeyRegistrationSchema, req.body, res);
      if (!body) return;

      const credentialResponse = body.response ?? body.credential ?? body;
      const summary = await this.verifyRegistrationHandler.execute({
        userId: auth.userId,
        tenantId: auth.tenantId,
        response: credentialResponse,
        clientId: body.clientId ?? body.client_id,
        origin: (req.headers.origin as string | undefined) || undefined,
        ip: req.ip,
      });

      res.status(201).json(summary);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  public listPasskeys = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = this.requireAuth(req, res);
      if (!auth) return;

      const passkeys = await this.listPasskeysHandler.execute(auth.userId, auth.tenantId);
      res.status(200).json({ count: passkeys.length, passkeys });
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  public revokePasskey = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const auth = this.requireAuth(req, res);
      if (!auth) return;

      const id = paramStr(req.params.id);
      await this.revokePasskeyHandler.execute(id, auth.userId, auth.tenantId);
      res.status(200).json({ revoked: true, id });
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  public beginAuthentication = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!this.beginAuthenticationHandler) {
        res.status(501).json({ error: 'Passkey login not configured' });
        return;
      }

      const body = parseBodyWithSchema(BeginPasskeyAuthenticationSchema, req.body, res);
      if (!body) return;

      const options = await this.beginAuthenticationHandler.execute({
        tenantId: req.tenantId!,
        email: body.email,
        clientId: body.clientId ?? body.client_id,
        origin: (req.headers.origin as string | undefined) || undefined,
        ip: req.ip,
      });

      res.status(200).json(options);
    } catch (error) {
      this.handleError(error, res, next);
    }
  };

  public verifyAuthentication = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!this.verifyAuthenticationHandler) {
        res.status(501).json({ error: 'Passkey login not configured' });
        return;
      }

      const body = parseBodyWithSchema(VerifyPasskeyAuthenticationSchema, req.body, res);
      if (!body) return;

      const assertionResponse = body.response ?? body.credential ?? body;
      const result = await this.verifyAuthenticationHandler.execute({
        tenantId: req.tenantId!,
        response: assertionResponse,
        challenge: body.challenge,
        clientId: body.clientId ?? body.client_id,
        origin: (req.headers.origin as string | undefined) || undefined,
        ip: req.ip,
      });

      if (result.refreshToken) {
        res.cookie('refresh_token', result.refreshToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          path: '/oauth2',
        });
      }

      res.status(200).json({
        token: result.accessToken,
        accessToken: result.accessToken,
        userId: result.userId,
        email: result.email,
        tenantId: result.tenantId,
        roles: result.roles,
        amr: result.amr,
      });
    } catch (error) {
      this.handleError(error, res, next);
    }
  };
}
