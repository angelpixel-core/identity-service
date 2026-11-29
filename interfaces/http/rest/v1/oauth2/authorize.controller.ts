import { Request, Response, NextFunction } from 'express';
import { IssueAuthorizationCodeCommandHandler } from '@identity/application/slices/oauth2_sessions/commands/issue_authorization_code/handler';
import { ResolveClientTenantContextQueryHandler } from '@identity/application/slices/clients/queries/resolve_client_tenant_context/handler';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';

function readAuthorizeParam(req: Request, key: string): string | undefined {
  const fromQuery = req.query[key];
  if (typeof fromQuery === 'string' && fromQuery.length > 0) return fromQuery;
  const fromBody = req.body?.[key];
  return typeof fromBody === 'string' && fromBody.length > 0 ? fromBody : undefined;
}

function extractAuthorizeUserContext(req: Request): { userId: string; tenantId: string } {
  const reqAny = req as Request & { user?: { id?: string; userId?: string; tenantId?: string } };
  const userId =
    reqAny.user?.id ||
    reqAny.user?.userId ||
    readAuthorizeParam(req, 'user_id') ||
    'user-session-default';
  const tenantId =
    reqAny.user?.tenantId ||
    req.tenantId ||
    readAuthorizeParam(req, 'tenant_id') ||
    'tenant-session-default';
  return { userId, tenantId };
}

function extractAuthorizeParams(req: Request) {
  const clientId = readAuthorizeParam(req, 'client_id') ?? '';
  const redirectUri = readAuthorizeParam(req, 'redirect_uri') ?? '';
  if (!clientId) {
    throw new OAuth2AuthenticationError('invalid_request', 'Missing client_id parameter', 400);
  }
  if (!redirectUri) {
    throw new OAuth2AuthenticationError('invalid_request', 'Missing redirect_uri parameter', 400);
  }
  return {
    clientId,
    redirectUri,
    responseType: readAuthorizeParam(req, 'response_type') ?? '',
    scope: readAuthorizeParam(req, 'scope'),
    state: readAuthorizeParam(req, 'state'),
    codeChallenge: readAuthorizeParam(req, 'code_challenge'),
    codeChallengeMethod: readAuthorizeParam(req, 'code_challenge_method'),
    nonce: readAuthorizeParam(req, 'nonce'),
    explicitTenantParam: readAuthorizeParam(req, 'tenant_id'),
    explicitDomainParam: readAuthorizeParam(req, 'domain'),
  };
}

type OAuthErrorLike = { statusCode?: number; errorCode: string; errorDescription?: string };

function isOAuthErrorLike(error: unknown): error is OAuthErrorLike {
  return (
    error instanceof OAuth2AuthenticationError ||
    (typeof error === 'object' && error !== null && 'errorCode' in error && typeof (error as OAuthErrorLike).errorCode === 'string')
  );
}

function handleAuthorizeError(error: unknown, res: Response, next: NextFunction): void {
  if (isOAuthErrorLike(error)) {
    res.status(error.statusCode || 400).json({
      error: error.errorCode,
      error_description: error.errorDescription,
    });
    return;
  }
  next(error);
}

/**
 * Driver Controller: OAuth2AuthorizeController
 * Maneja solicitudes interactivas de autorización (GET y POST /oauth2/authorize).
 */
export class OAuth2AuthorizeController {
  constructor(
    private readonly issueAuthCodeHandler: IssueAuthorizationCodeCommandHandler,
    private readonly resolveContextHandler?: ResolveClientTenantContextQueryHandler
  ) {}

  private async resolveTenantId(
    req: Request,
    fallbackTenantId: string,
    params: ReturnType<typeof extractAuthorizeParams>
  ): Promise<string> {
    if (!this.resolveContextHandler) return fallbackTenantId;
    const resolved = await this.resolveContextHandler.resolveIfBoundOrExplicit({
      clientId: params.clientId,
      tenantId: params.explicitTenantParam,
      domain: params.explicitDomainParam,
      redirectUri: params.redirectUri,
      origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      ip: req.ip,
    });
    return resolved ? resolved.tenantId : fallbackTenantId;
  }

  public authorize = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const params = extractAuthorizeParams(req);
      const { userId, tenantId } = extractAuthorizeUserContext(req);
      const resolvedTenantId = await this.resolveTenantId(req, tenantId, params);

      const result = await this.issueAuthCodeHandler.execute({
        clientId: params.clientId,
        redirectUri: params.redirectUri,
        responseType: params.responseType,
        scope: params.scope,
        state: params.state,
        codeChallenge: params.codeChallenge,
        codeChallengeMethod: params.codeChallengeMethod,
        userId,
        tenantId: resolvedTenantId,
        nonce: params.nonce,
      });

      if (req.headers.accept?.includes('application/json')) {
        res.setHeader('Location', result.callbackUrl);
        res.status(200).json({
          code: result.code,
          redirect_uri: result.redirectUri,
          state: result.state,
          callback_url: result.callbackUrl,
        });
        return;
      }

      res.redirect(302, result.callbackUrl);
    } catch (error: unknown) {
      handleAuthorizeError(error, res, next);
    }
  };
}
