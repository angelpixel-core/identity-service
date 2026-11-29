import crypto from 'crypto';
import { ClientApplicationRepositoryPort } from '@identity/domain/ports/repositories/client_application_repository_port';
import { HashProviderPort } from '@identity/application/ports/security/hash_provider_port';
import { TokenProviderPort } from '@identity/application/ports/security/token_provider_port';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';
import { ClientId } from '@identity/domain/value_objects/client_id/value';
import { ClientSecret } from '@identity/domain/value_objects/client_secret/value';
import { DomainValidationError } from '@identity/domain/exceptions/user/error';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { AuthenticateClientM2MCommand } from './command';
import { OAuth2TokenResponseDTO } from '@identity/application/slices/clients/dtos/oauth2_token/dto';
import { MetricsPort } from '@shared/domain/telemetry/metrics_port';

export interface AuthenticateClientM2MConfig {
  defaultExpiresInSeconds?: number;
  issuer?: string;
  audience?: string;
}

/**
 * Caso de Uso (Command): Autenticación de clientes confidenciales y emisión de token M2M (RFC 6749 Sección 4.4 & RFC 7519).
 */
export class AuthenticateClientM2MCommandHandler {
  private readonly defaultExpiresInSeconds: number;
  private readonly issuer: string;
  private readonly audience: string;

  constructor(
    private readonly clientRepository: ClientApplicationRepositoryPort,
    private readonly hashProvider: HashProviderPort,
    private readonly tokenProvider: TokenProviderPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger(),
    optionsOrExpiresIn: number | AuthenticateClientM2MConfig = 3600,
    private readonly metricsPort?: MetricsPort
  ) {
    if (typeof optionsOrExpiresIn === 'number') {
      this.defaultExpiresInSeconds = optionsOrExpiresIn;
      this.issuer = 'https://auth.angelpixel.io';
      this.audience = 'https://api.angelpixel.io';
    } else {
      this.defaultExpiresInSeconds = optionsOrExpiresIn.defaultExpiresInSeconds ?? 3600;
      this.issuer = optionsOrExpiresIn.issuer ?? 'https://auth.angelpixel.io';
      this.audience = optionsOrExpiresIn.audience ?? 'https://api.angelpixel.io';
    }
  }

  private parseClientId(rawClientId?: string): ClientId {
    if (!rawClientId || typeof rawClientId !== 'string' || rawClientId.trim().length === 0) {
      throw new OAuth2AuthenticationError('invalid_request', 'Missing client_id parameter', 400);
    }
    try {
      return ClientId.create(rawClientId);
    } catch (err: unknown) {
      const msg = err instanceof DomainValidationError ? err.message : 'Invalid client_id format';
      throw new OAuth2AuthenticationError('invalid_client', `Client authentication failed: ${msg}`, 401);
    }
  }

  private parseClientSecret(rawSecret?: string): ClientSecret | undefined {
    if (!rawSecret || typeof rawSecret !== 'string' || rawSecret.trim().length === 0) {
      return undefined;
    }
    try {
      return ClientSecret.create(rawSecret);
    } catch {
      throw new OAuth2AuthenticationError('invalid_client', 'Client authentication failed: invalid client credentials', 401);
    }
  }

  private authorizeRequestedScopes(
    client: Awaited<ReturnType<ClientApplicationRepositoryPort['findByClientId']>> & object,
    clientId: ClientId,
    rawScope?: string
  ): string | undefined {
    const requestedScopes =
      rawScope && typeof rawScope === 'string' && rawScope.trim().length > 0
        ? rawScope.trim().split(/\s+/).filter(Boolean)
        : undefined;
    const scopeResult = client.filterAuthorizedScopes(requestedScopes);
    if (!scopeResult.authorized) {
      throw new OAuth2AuthenticationError(
        'invalid_scope',
        `Requested scope "${scopeResult.unauthorizedScope}" is not authorized for client "${clientId.getValue()}"`,
        400
      );
    }
    return scopeResult.grantedScopes.length > 0 ? scopeResult.grantedScopes.join(' ') : undefined;
  }

  private async authenticateAndAuthorizeScopes(command: AuthenticateClientM2MCommand): Promise<{
    clientId: ClientId;
    grantedScope?: string;
  }> {
    if (!command.grantType || typeof command.grantType !== 'string' || command.grantType.trim().length === 0) {
      throw new OAuth2AuthenticationError('invalid_request', 'Missing grant_type parameter', 400);
    }
    if (command.grantType !== 'client_credentials') {
      throw new OAuth2AuthenticationError(
        'unsupported_grant_type',
        `Unsupported grant_type: "${command.grantType}". Only "client_credentials" is supported on this endpoint.`,
        400
      );
    }
    const clientId = this.parseClientId(command.clientId);
    const client = await this.clientRepository.findByClientId(clientId);
    if (!client) {
      throw new OAuth2AuthenticationError('invalid_client', `Client application "${clientId.getValue()}" was not found`, 401);
    }
    await client.validateClientCredentialsGrant(this.parseClientSecret(command.clientSecret), this.hashProvider);

    return {
      clientId,
      grantedScope: this.authorizeRequestedScopes(client, clientId, command.scope),
    };
  }

  private async recordFailureAndRethrow(err: unknown, command: AuthenticateClientM2MCommand): Promise<never> {
    this.metricsPort?.recordAuthAttempt({ method: 'client_credentials', result: 'failure' });
    const reason =
      err instanceof OAuth2AuthenticationError
        ? `${err.errorCode}: ${err.errorDescription}`
        : err instanceof Error
        ? err.message
        : 'unknown_authentication_error';

    await this.auditLogger.logEvent({
      eventType: 'client_authentication_failed',
      clientId: command.clientId || undefined,
      timestamp: new Date(),
      ip: command.ip,
      reason,
    });
    throw err;
  }

  public async execute(command: AuthenticateClientM2MCommand): Promise<OAuth2TokenResponseDTO> {
    try {
      const { clientId, grantedScope } = await this.authenticateAndAuthorizeScopes(command);
      const jti = crypto.randomUUID();
      const access_token = await this.tokenProvider.generateToken({
        userId: clientId.getValue(),
        claims: {
          iss: this.issuer,
          aud: this.audience,
          sub: clientId.getValue(),
          client_id: clientId.getValue(),
          token_type: 'Bearer',
          jti,
          ...(grantedScope ? { scope: grantedScope } : {}),
        },
      });

      await this.auditLogger.logEvent({
        eventType: 'client_authenticated',
        clientId: clientId.getValue(),
        timestamp: new Date(),
        ip: command.ip,
        metadata: { scope: grantedScope, token_type: 'Bearer', jti },
      });
      this.metricsPort?.recordAuthAttempt({ method: 'client_credentials', result: 'success' });
      this.metricsPort?.recordTokensIssued({ grantType: 'client_credentials', tokenType: 'access' });

      return {
        access_token,
        token_type: 'Bearer',
        expires_in: this.defaultExpiresInSeconds,
        ...(grantedScope ? { scope: grantedScope } : {}),
      };
    } catch (err: unknown) {
      return this.recordFailureAndRethrow(err, command);
    }
  }
}
