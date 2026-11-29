import { ClientApplicationRepositoryPort } from '@identity/domain/ports/repositories/client_application_repository_port';
import { AuthorizationCodeRepositoryPort } from '@identity/domain/ports/repositories/authorization_code_repository_port';
import { HashProviderPort } from '@identity/application/ports/security/hash_provider_port';
import { AsymmetricKeyProviderPort } from '@identity/domain/ports/crypto/asymmetric_key_provider_port';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { ClientId } from '@identity/domain/value_objects/client_id/value';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { ExchangeAuthorizationCodeCommand } from './command';
import { ExchangeAuthorizationCodeResultDto } from './dto';
import { MetricsPort } from '@shared/domain/telemetry/metrics_port';

/**
 * Caso de Uso (Command Slice): ExchangeAuthorizationCodeCommandHandler
 * Realiza el canje seguro de un AuthorizationCode por tokens RS256 cumpliendo RFC 6749 y RFC 7636.
 */
export class ExchangeAuthorizationCodeCommandHandler {
  constructor(
    private readonly clientRepository: ClientApplicationRepositoryPort,
    private readonly authCodeRepository: AuthorizationCodeRepositoryPort,
    private readonly hashProvider: HashProviderPort,
    private readonly asymmetricKeyProvider: AsymmetricKeyProviderPort,
    private readonly auditLogger?: SecurityAuditLoggerPort,
    private readonly tokenLifetimeSeconds: number = 900,
    private readonly issuerUrl: string = 'http://localhost:4000',
    private readonly metricsPort?: MetricsPort
  ) {}

  private async validateClient(command: ExchangeAuthorizationCodeCommand) {
    if (command.grantType !== 'authorization_code') {
      throw new OAuth2AuthenticationError(
        'unsupported_grant_type',
        `Unsupported grant_type: "${command.grantType}". Expected "authorization_code".`,
        400
      );
    }

    let clientId: ClientId;
    try {
      clientId = ClientId.create(command.clientId);
    } catch {
      throw new OAuth2AuthenticationError('invalid_client', 'Invalid client_id parameter format', 400);
    }

    const client = await this.clientRepository.findByClientId(clientId);
    if (!client) throw new OAuth2AuthenticationError('invalid_client', 'Client application not found', 401);
    if (!client.isActive()) throw new OAuth2AuthenticationError('invalid_client', 'Client application is deactivated', 401);
    if (!client.hasGrantType('authorization_code')) {
      throw new OAuth2AuthenticationError('unauthorized_client', 'Client application is not authorized for authorization_code grant type', 400);
    }

    if (client.getClientType() === 'confidential') {
      const secretHash = client.getClientSecretHash();
      if (!secretHash || !command.clientSecret) {
        throw new OAuth2AuthenticationError('invalid_client', 'Client authentication failed', 401);
      }
      if (!(await this.hashProvider.compare(command.clientSecret, secretHash))) {
        throw new OAuth2AuthenticationError('invalid_client', 'Invalid client secret', 401);
      }
    }
    return client;
  }

  private assertAuthCodeMatchesClientAndUri(
    authCode: NonNullable<Awaited<ReturnType<AuthorizationCodeRepositoryPort['findByCode']>>>,
    clientId: ClientId,
    redirectUri?: string
  ): void {
    if (authCode.isExpired()) {
      throw new OAuth2AuthenticationError('invalid_grant', 'Authorization code has expired', 400);
    }
    if (!authCode.getClientId().equals(clientId)) {
      throw new OAuth2AuthenticationError('invalid_grant', 'Authorization code does not belong to this client', 400);
    }
    if (redirectUri && authCode.getRedirectUri() !== redirectUri.trim()) {
      throw new OAuth2AuthenticationError('invalid_grant', 'redirect_uri does not match the URI provided in the authorization request', 400);
    }
  }

  private async validateAndConsumeAuthCode(
    command: ExchangeAuthorizationCodeCommand,
    client: Awaited<ReturnType<ExchangeAuthorizationCodeCommandHandler['validateClient']>>
  ) {
    if (!command.code || typeof command.code !== 'string' || command.code.trim().length === 0) {
      throw new OAuth2AuthenticationError('invalid_request', 'Missing code parameter', 400);
    }
    const authCode = await this.authCodeRepository.findByCode(command.code.trim());
    if (!authCode) {
      throw new OAuth2AuthenticationError('invalid_grant', 'Authorization code not found or invalid', 400);
    }
    if (authCode.isConsumed()) {
      await this.auditLogger?.logEvent({
        eventType: 'code_reuse_violation',
        clientId: client.getClientId().getValue(),
        timestamp: new Date(),
        reason: 'Authorization code has already been consumed (replay attack detected)',
        metadata: { tenantId: authCode.getTenantId().getValue(), code: authCode.getCode(), ip: command.ip },
      });
      throw new OAuth2AuthenticationError('invalid_grant', 'Authorization code has already been consumed (replay attack detected)', 400);
    }
    this.assertAuthCodeMatchesClientAndUri(authCode, client.getClientId(), command.redirectUri);
    await this.verifyPkceIfRequired(authCode, client.getClientId().getValue(), command);
    authCode.consume();
    await this.authCodeRepository.save(authCode);
    return authCode;
  }

  private async verifyPkceIfRequired(
    authCode: NonNullable<Awaited<ReturnType<AuthorizationCodeRepositoryPort['findByCode']>>>,
    clientIdValue: string,
    command: ExchangeAuthorizationCodeCommand
  ): Promise<void> {
    if (!authCode.getCodeChallenge()) return;
    if (!command.codeVerifier || command.codeVerifier.trim().length === 0) {
      throw new OAuth2AuthenticationError('invalid_grant', 'code_verifier is required for PKCE-protected authorization codes', 400);
    }
    if (!authCode.verifyCodeChallenge(command.codeVerifier.trim())) {
      authCode.consume();
      await this.authCodeRepository.save(authCode);
      await this.auditLogger?.logEvent({
        eventType: 'pkce_verification_failed',
        clientId: clientIdValue,
        timestamp: new Date(),
        reason: 'code_verifier does not match code_challenge',
        metadata: { tenantId: authCode.getTenantId().getValue(), code: authCode.getCode(), ip: command.ip },
      });
      throw new OAuth2AuthenticationError('invalid_grant', 'code_verifier does not match code_challenge', 400);
    }
  }

  public async execute(command: ExchangeAuthorizationCodeCommand): Promise<ExchangeAuthorizationCodeResultDto> {
    try {
      const client = await this.validateClient(command);
      const authCode = await this.validateAndConsumeAuthCode(command, client);

      const accessPayload: Record<string, unknown> = {
        sub: authCode.getUserId(),
        iss: this.issuerUrl,
        aud: client.getClientId().getValue(),
        client_id: client.getClientId().getValue(),
        tenant_id: authCode.getTenantId().getValue(),
        scope: authCode.getScope(),
      };

      const idPayload: Record<string, unknown> = {
        sub: authCode.getUserId(),
        iss: this.issuerUrl,
        aud: client.getClientId().getValue(),
        tenantId: authCode.getTenantId().getValue(),
        ...(authCode.getNonce() ? { nonce: authCode.getNonce() } : {}),
      };

      const accessToken = await this.asymmetricKeyProvider.signToken(accessPayload, {
        expiresIn: this.tokenLifetimeSeconds,
      });

      const idToken = await this.asymmetricKeyProvider.signToken(idPayload, {
        expiresIn: this.tokenLifetimeSeconds,
      });

      this.metricsPort?.recordAuthAttempt({
        method: 'authorization_code',
        result: 'success',
      tenantId: authCode.getTenantId().getValue(),
    });

    this.metricsPort?.recordTokensIssued({
      grantType: 'authorization_code',
      tokenType: 'access',
      tenantId: authCode.getTenantId().getValue(),
    });

    this.metricsPort?.recordTokensIssued({
      grantType: 'authorization_code',
      tokenType: 'id',
      tenantId: authCode.getTenantId().getValue(),
    });

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: this.tokenLifetimeSeconds,
      id_token: idToken,
      scope: authCode.getScope(),
    };
    } catch (err: unknown) {
      this.metricsPort?.recordAuthAttempt({
        method: 'authorization_code',
        result: 'failure',
      });
      throw err;
    }
  }
}