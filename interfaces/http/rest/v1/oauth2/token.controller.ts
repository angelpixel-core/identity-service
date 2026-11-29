import { Request, Response, NextFunction } from 'express';
import { AuthenticateClientM2MCommandHandler } from '@identity/application/slices/clients/commands/authenticate_client_m2m/handler';
import { ExchangeAuthorizationCodeCommandHandler } from '@identity/application/slices/oauth2_sessions/commands/exchange_authorization_code/handler';
import { RotateRefreshTokenCommandHandler } from '@identity/application/slices/oauth2_sessions/commands/rotate_refresh_token/handler';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { OAuth2TokenRequestDTO, validateOAuth2TokenRequest } from './oauth2.schemas';

function readParam(req: Request, keys: string[]): string | undefined {
  for (const key of keys) {
    const val = req.body?.[key];
    if (typeof val === 'string' && val.length > 0) return val;
  }
  for (const key of keys) {
    const val = req.query?.[key];
    if (typeof val === 'string' && val.length > 0) return val;
  }
  return undefined;
}

function parseBasicAuthHeader(authHeader: string | undefined): {
  hasBasicAuth: boolean;
  clientId: string;
  clientSecret: string;
} {
  if (!authHeader?.startsWith('Basic ')) {
    return { hasBasicAuth: false, clientId: '', clientSecret: '' };
  }
  const rawCredentials = authHeader.slice(6).trim();
  if (!rawCredentials) {
    throw new OAuth2AuthenticationError(
      'invalid_client',
      'Malformed HTTP Basic Authorization header: credentials missing',
      401
    );
  }
  const decoded = decodeBase64BasicCredentials(rawCredentials);
  const delimiterIndex = decoded.indexOf(':');
  if (delimiterIndex === -1) {
    throw new OAuth2AuthenticationError(
      'invalid_client',
      'Malformed HTTP Basic Authorization header: missing secret delimiter',
      401
    );
  }
  return {
    hasBasicAuth: true,
    clientId: decoded.slice(0, delimiterIndex),
    clientSecret: decoded.slice(delimiterIndex + 1),
  };
}

function decodeBase64BasicCredentials(rawCredentials: string): string {
  try {
    return Buffer.from(rawCredentials, 'base64').toString('utf-8');
  } catch {
    throw new OAuth2AuthenticationError(
      'invalid_client',
      'Malformed HTTP Basic Authorization header: invalid base64 encoding',
      401
    );
  }
}

function resolveClientCredentials(req: Request): { clientId: string; clientSecret: string } {
  const bodyClientId = readParam(req, ['client_id']) ?? '';
  const bodyClientSecret = readParam(req, ['client_secret']) ?? '';
  const basic = parseBasicAuthHeader(req.headers.authorization);

  if (basic.hasBasicAuth && (bodyClientId || bodyClientSecret)) {
    throw new OAuth2AuthenticationError(
      'invalid_request',
      'Multiple client authentication methods detected: cannot mix HTTP Basic Authentication and request body credentials',
      400
    );
  }
  return basic.hasBasicAuth
    ? { clientId: basic.clientId, clientSecret: basic.clientSecret }
    : { clientId: bodyClientId, clientSecret: bodyClientSecret };
}

/**
 * Extrae credenciales y parámetros según RFC 6749 (HTTP Basic Auth o Request Body).
 */
export function extractOAuth2TokenParams(req: Request) {
  const credentials = resolveClientCredentials(req);
  const forwardedIp = req.headers['x-forwarded-for'] as string | undefined;
  return {
    grantType: readParam(req, ['grant_type']) ?? '',
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    scope: readParam(req, ['scope']),
    code: readParam(req, ['code']),
    redirectUri: readParam(req, ['redirect_uri', 'redirectUri']),
    codeVerifier: readParam(req, ['code_verifier', 'codeVerifier']),
    refreshToken:
      readParam(req, ['refresh_token', 'refreshToken']) ?? req.cookies?.refresh_token,
    ip: req.ip ?? forwardedIp ?? req.socket?.remoteAddress,
  };
}

function attachRefreshCookie(req: Request, res: Response, refreshToken: string): void {
  const isV1 = Boolean(req.originalUrl?.includes('/api/v1') || req.baseUrl?.includes('/api/v1'));
  res.cookie('refresh_token', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: isV1 ? '/api/v1/oauth2' : '/oauth2',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

type OAuthErrorLike = { statusCode?: number; errorCode: string; errorDescription?: string };

function isOAuthErrorLike(error: unknown): error is OAuthErrorLike {
  return (
    error instanceof OAuth2AuthenticationError ||
    (typeof error === 'object' && error !== null && 'errorCode' in error && typeof (error as OAuthErrorLike).errorCode === 'string')
  );
}

function shouldSendWwwAuthenticate(error: OAuthErrorLike, req: Request): boolean {
  const isUnauthorized = error.statusCode === 401 || (!error.statusCode && error.errorCode === 'invalid_client');
  return Boolean(isUnauthorized && req.headers.authorization?.startsWith('Basic '));
}

function handleTokenIssueError(error: unknown, req: Request, res: Response, next: NextFunction): void {
  if (!isOAuthErrorLike(error)) {
    next(error);
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  if (shouldSendWwwAuthenticate(error, req)) {
    res.setHeader('WWW-Authenticate', 'Basic realm="OAuth2"');
  }
  res.status(error.statusCode || 400).json({
    error: error.errorCode,
    error_description: error.errorDescription,
  });
}

/**
 * REST Driver Controller: OAuth2TokenController
 * Implementa el endpoint de emisión de tokens OAuth2 / OIDC conforme a RFC 6749 y RFC 7636.
 */
export class OAuth2TokenController {
  constructor(
    private readonly authenticateM2MHandler: AuthenticateClientM2MCommandHandler,
    private readonly exchangeAuthCodeHandler?: ExchangeAuthorizationCodeCommandHandler,
    private readonly rotateRefreshTokenHandler?: RotateRefreshTokenCommandHandler
  ) {}

  private async handleAuthorizationCodeGrant(params: OAuth2TokenRequestDTO) {
    if (!this.exchangeAuthCodeHandler) {
      throw new OAuth2AuthenticationError(
        'unsupported_grant_type',
        'authorization_code grant handler is not configured on this server instance',
        500
      );
    }
    return this.exchangeAuthCodeHandler.execute({
      grantType: params.grantType,
      clientId: params.clientId,
      clientSecret: params.clientSecret || undefined,
      code: params.code || '',
      redirectUri: params.redirectUri || '',
      codeVerifier: params.codeVerifier,
      ip: params.ip,
    });
  }

  private async handleRefreshTokenGrant(params: OAuth2TokenRequestDTO, req: Request, res: Response) {
    if (!this.rotateRefreshTokenHandler) {
      throw new OAuth2AuthenticationError(
        'unsupported_grant_type',
        'refresh_token grant handler is not configured on this server instance',
        500
      );
    }
    if (!params.refreshToken) {
      throw new OAuth2AuthenticationError('invalid_request', 'Missing refresh_token parameter', 400);
    }

    const rotateResult = await this.rotateRefreshTokenHandler.execute({
      refreshToken: params.refreshToken,
      clientId: params.clientId || undefined,
      ip: params.ip,
    });
    attachRefreshCookie(req, res, rotateResult.new_refresh_token);

    return {
      access_token: rotateResult.access_token,
      token_type: rotateResult.token_type,
      expires_in: rotateResult.expires_in,
      refresh_token: rotateResult.new_refresh_token,
      ...(rotateResult.id_token ? { id_token: rotateResult.id_token } : {}),
    };
  }

  private async dispatchGrant(params: OAuth2TokenRequestDTO, req: Request, res: Response) {
    if (params.grantType === 'client_credentials') {
      return this.authenticateM2MHandler.execute({
        grantType: params.grantType,
        clientId: params.clientId,
        clientSecret: params.clientSecret,
        scope: params.scope,
        ip: params.ip,
      });
    }
    if (params.grantType === 'authorization_code') {
      return this.handleAuthorizationCodeGrant(params);
    }
    return this.handleRefreshTokenGrant(params, req, res);
  }

  public issueToken = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const validatedParams = validateOAuth2TokenRequest(extractOAuth2TokenParams(req));
      const tokenResponse = await this.dispatchGrant(validatedParams, req, res);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      res.status(200).json(tokenResponse);
    } catch (error: unknown) {
      handleTokenIssueError(error, req, res, next);
    }
  };
}
