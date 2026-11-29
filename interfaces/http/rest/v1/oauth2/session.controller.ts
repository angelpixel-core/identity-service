import { Request, Response, NextFunction } from 'express';
import { RotateRefreshTokenCommandHandler } from '@identity/application/slices/oauth2_sessions/commands/rotate_refresh_token/handler';
import { RevokeSessionCommandHandler } from '@identity/application/slices/oauth2_sessions/commands/revoke_session/handler';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';

export interface CookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'strict' | 'lax' | 'none';
  path: string;
  maxAge: number;
}

function extractRefreshToken(req: Request): string {
  return req.cookies?.refresh_token || req.body?.refresh_token || '';
}

function extractClientIp(req: Request): string | undefined {
  return (req.headers['x-forwarded-for'] as string | undefined) || req.socket.remoteAddress;
}

function setNoStoreHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
}

type OAuthErrorLike = { statusCode?: number; errorCode: string; errorDescription?: string };

function isOAuthErrorLike(error: unknown): error is OAuthErrorLike {
  return (
    error instanceof OAuth2AuthenticationError ||
    (typeof error === 'object' && error !== null && 'errorCode' in error && typeof (error as OAuthErrorLike).errorCode === 'string')
  );
}

function handleSessionOAuth2Error(error: unknown, res: Response, next: NextFunction): void {
  if (!isOAuthErrorLike(error)) {
    next(error);
    return;
  }
  setNoStoreHeaders(res);
  res.status(error.statusCode || 400).json({
    error: error.errorCode,
    error_description: error.errorDescription,
  });
}

/**
 * Controller: OAuth2SessionController
 * Expone los endpoints de ciclo de vida de sesiones y rotación de Refresh Tokens (US-09).
 */
export class OAuth2SessionController {
  constructor(
    private readonly rotateHandler: RotateRefreshTokenCommandHandler,
    private readonly revokeHandler: RevokeSessionCommandHandler
  ) {}

  private getCookieOptions(req: Request, maxAgeMs: number = 30 * 24 * 60 * 60 * 1000): CookieOptions {
    const isV1 = Boolean(req.originalUrl?.includes('/api/v1') || req.baseUrl?.includes('/api/v1'));
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: isV1 ? '/api/v1/oauth2' : '/oauth2',
      maxAge: maxAgeMs,
    };
  }

  public refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const refreshToken = extractRefreshToken(req);
      if (!refreshToken) {
        throw new OAuth2AuthenticationError(
          'invalid_request',
          'Missing refresh_token parameter or HttpOnly cookie',
          400
        );
      }

      const result = await this.rotateHandler.execute({
        refreshToken,
        clientId: req.body?.client_id || undefined,
        ip: extractClientIp(req),
        userAgent: req.headers['user-agent'],
      });

      res.cookie('refresh_token', result.new_refresh_token, this.getCookieOptions(req));
      setNoStoreHeaders(res);
      res.status(200).json({
        access_token: result.access_token,
        token_type: result.token_type,
        expires_in: result.expires_in,
        ...(result.id_token ? { id_token: result.id_token } : {}),
      });
    } catch (error: unknown) {
      handleSessionOAuth2Error(error, res, next);
    }
  };

  public revoke = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const refreshToken = extractRefreshToken(req);
      if (refreshToken) {
        await this.revokeHandler.execute({
          refreshToken,
          ip: extractClientIp(req),
          reason: req.body?.reason || 'user_logout',
        });
      }

      res.cookie('refresh_token', '', this.getCookieOptions(req, 0));
      setNoStoreHeaders(res);
      res.status(200).json({ message: 'Session revoked successfully' });
    } catch (error: unknown) {
      handleSessionOAuth2Error(error, res, next);
    }
  };
}
