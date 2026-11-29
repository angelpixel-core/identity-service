import { WebAuthnCredentialRepositoryPort } from '@identity/domain/ports/repositories/webauthn_credential_repository_port';
import { TenantPolicy } from '@identity/domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '@identity/domain/ports/repositories/tenant_policy_repository_port';
import { RefreshSession } from '@identity/domain/entities/refresh_session/aggregate';
import { RefreshSessionRepositoryPort } from '@identity/domain/ports/repositories/refresh_session_repository_port';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { CacheProviderPort } from '@identity/application/ports/cache/cache_provider_port';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { TokenProviderPort } from '@identity/application/ports/security/token_provider_port';
import { WebAuthnVerifierPort } from '@identity/application/ports/security/webauthn_verifier_port';
import { UserRepositoryPort } from '@identity/domain/ports/repositories/user_repository_port';
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';
import { KycClaimsResolver } from '@identity/application/slices/kyc/services/kyc_claims_resolver';
import {
  PasskeyAuthSuccessDTO,
  VerifyPasskeyAuthenticationCommand,
} from './command';

export type {
  PasskeyAuthSuccessDTO,
  VerifyPasskeyAuthenticationCommand,
} from './command';

interface StoredAuthChallenge {
  readonly challenge: string;
  readonly rpID: string;
  readonly expectedOrigins: string[];
  readonly clientId?: string;
}

function authChallengeKey(tenantId: string, challenge: string): string {
  return `webauthn_auth:${tenantId}:${challenge}`;
}

function decodeChallengeFromClientData(clientDataJSON: unknown): string | null {
  if (typeof clientDataJSON !== 'string' || !clientDataJSON.trim()) return null;
  try {
    const padded = clientDataJSON.replace(/-/g, '+').replace(/_/g, '/');
    const parsed = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
    return typeof parsed?.challenge === 'string' ? parsed.challenge : null;
  } catch {
    return null;
  }
}

function extractChallengeFromResponse(response: unknown): string | null {
  if (!response || typeof response !== 'object') return null;
  const r = response as { challenge?: unknown; response?: { clientDataJSON?: unknown } };
  if (typeof r.challenge === 'string' && r.challenge.trim()) {
    return r.challenge.trim();
  }
  return decodeChallengeFromClientData(r.response?.clientDataJSON);
}


export class VerifyPasskeyAuthenticationCommandHandler {
  constructor(
    private readonly credentialRepository: WebAuthnCredentialRepositoryPort,
    private readonly userRepository: UserRepositoryPort,
    private readonly policyRepository: TenantPolicyRepositoryPort,
    private readonly verifier: WebAuthnVerifierPort,
    private readonly cacheProvider: CacheProviderPort,
    private readonly tokenProvider: TokenProviderPort,
    private readonly refreshSessionRepository?: RefreshSessionRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger(),
    private readonly kycClaimsResolver?: KycClaimsResolver
  ) {}

  private async logPasskeyAuthFailure(
    tenantId: TenantId,
    reason: string,
    ip?: string,
    userId?: string
  ): Promise<void> {
    await this.auditLogger.logEvent({
      eventType: 'PASSKEY_AUTH_FAILED',
      severity: 'WARN',
      status: 'FAILURE',
      tenantId: tenantId.getValue(),
      ...(userId ? { actor: { userId, type: 'USER', ip } } : { ip }),
      timestamp: new Date(),
      reason,
    });
  }

  private async resolveChallengeAndCredential(cmd: VerifyPasskeyAuthenticationCommand, tenantId: TenantId) {
    const challenge = cmd.challenge?.trim() || extractChallengeFromResponse(cmd.response);
    if (!challenge) {
      await this.logPasskeyAuthFailure(tenantId, 'missing_challenge', cmd.ip);
      throw new OAuth2AuthenticationError('invalid_grant', 'Missing WebAuthn challenge', 401);
    }

    const key = authChallengeKey(tenantId.getValue(), challenge);
    const stored = await this.cacheProvider.get<StoredAuthChallenge>(key);
    await this.cacheProvider.delete(key);
    if (!stored) {
      await this.logPasskeyAuthFailure(tenantId, 'expired_or_consumed_challenge', cmd.ip);
      throw new OAuth2AuthenticationError('invalid_grant', 'WebAuthn authentication challenge expired or already consumed', 401);
    }

    const rawResponse = (cmd.response ?? {}) as Record<string, unknown>;
    const credentialId = typeof rawResponse.id === 'string' ? rawResponse.id : '';
    const credential = credentialId
      ? await this.credentialRepository.findByCredentialId(credentialId, tenantId)
      : null;
    if (!credential) {
      await this.logPasskeyAuthFailure(tenantId, 'credential_not_found', cmd.ip);
      throw new OAuth2AuthenticationError('invalid_grant', 'Unknown Passkey credential', 401);
    }
    return { stored, credential };
  }

  private async verifyAssertionResponse(
    cmd: VerifyPasskeyAuthenticationCommand,
    tenantId: TenantId,
    stored: StoredAuthChallenge,
    credential: NonNullable<Awaited<ReturnType<WebAuthnCredentialRepositoryPort['findByCredentialId']>>>
  ) {
    if (!this.verifier.verifyAuthenticationResponse) {
      throw new Error('WebAuthnVerifierPort.verifyAuthenticationResponse is not configured');
    }
    let verification;
    try {
      verification = await this.verifier.verifyAuthenticationResponse({
        response: cmd.response,
        expectedChallenge: stored.challenge,
        expectedOrigin: stored.expectedOrigins,
        expectedRPID: stored.rpID,
        credential: {
          id: credential.getCredentialId(),
          publicKeyCose: credential.getPublicKeyCose(),
          counter: credential.getCounter(),
          transports: credential.getTransports(),
        },
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'assertion_verification_failed';
      await this.logPasskeyAuthFailure(tenantId, reason, cmd.ip, credential.getUserId());
      throw new OAuth2AuthenticationError('invalid_grant', 'Passkey verification failed', 401);
    }
    if (!verification.verified) {
      await this.logPasskeyAuthFailure(tenantId, 'assertion_not_verified', cmd.ip, credential.getUserId());
      throw new OAuth2AuthenticationError('invalid_grant', 'Passkey verification failed', 401);
    }
    return verification;
  }

  private async recordAssertionCounterOrThrow(
    credential: NonNullable<Awaited<ReturnType<WebAuthnCredentialRepositoryPort['findByCredentialId']>>>,
    newCounter: number,
    tenantId: TenantId,
    ip?: string
  ): Promise<void> {
    try {
      credential.recordAssertionCounter(newCounter);
    } catch {
      await this.auditLogger.logEvent({
        eventType: 'PASSKEY_CLONE_DETECTED',
        severity: 'CRITICAL',
        status: 'DENIED',
        tenantId: tenantId.getValue(),
        actor: { userId: credential.getUserId(), type: 'USER', ip },
        timestamp: new Date(),
        reason: 'sign_count_regression',
        details: {
          credentialId: credential.getCredentialId(),
          storedCounter: credential.getCounter(),
          receivedCounter: newCounter,
        },
      });
      throw new OAuth2AuthenticationError('invalid_grant', 'Passkey clone detected (signCount regression)', 401);
    }
  }

  public async execute(cmd: VerifyPasskeyAuthenticationCommand): Promise<PasskeyAuthSuccessDTO> {
    const tenantId = TenantId.create(cmd.tenantId);
    const persistedPolicy = await this.policyRepository.findByTenantId(tenantId);
    const policy = persistedPolicy ?? TenantPolicy.defaultFor(tenantId);

    if (!policy.getAllowedAuthMethods().passkeys) {
      throw new OAuth2AuthenticationError(
        'auth_method_disabled_for_tenant',
        `Passkeys are disabled for tenant "${tenantId.getValue()}"`,
        403
      );
    }

    const { stored, credential } = await this.resolveChallengeAndCredential(cmd, tenantId);
    const verification = await this.verifyAssertionResponse(cmd, tenantId, stored, credential);
    await this.recordAssertionCounterOrThrow(credential, verification.newCounter, tenantId, cmd.ip);

    await this.credentialRepository.save(credential);

    const user = await this.userRepository.findById(credential.getUserId(), tenantId);
    if (!user) {
      throw new OAuth2AuthenticationError('invalid_grant', 'User account not found', 401);
    }

    const amr = ['hwk', 'user'] as const;
    const effectiveClientId = cmd.clientId ?? stored.clientId;
    const { accessToken, refreshToken } = await this.issueSessionTokens(
      user,
      effectiveClientId,
      amr
    );

    await this.auditLogger.logEvent({
      eventType: 'PASSKEY_AUTH_SUCCESS',
      severity: 'INFO',
      status: 'SUCCESS',
      tenantId: tenantId.getValue(),
      actor: { userId: user.getId(), type: 'USER', ip: cmd.ip },
      timestamp: new Date(),
      details: {
        credentialId: credential.getCredentialId(),
        amr: [...amr],
      },
    });

    return {
      accessToken,
      refreshToken,
      userId: user.getId(),
      email: user.getEmail().getValue(),
      tenantId: user.getTenantId().getValue(),
      roles: user.getRoles(),
      amr: [...amr],
    };
  }

  private async issueSessionTokens(
    user: NonNullable<Awaited<ReturnType<UserRepositoryPort['findById']>>>,
    effectiveClientId: string | undefined,
    amr: readonly string[]
  ): Promise<{ accessToken: string; refreshToken?: string }> {
    const kycClaims = this.kycClaimsResolver
      ? await this.kycClaimsResolver.resolveClaims(user.getId(), user.getTenantId().getValue())
      : null;

    const accessToken = await this.tokenProvider.generateToken({
      userId: user.getId(),
      email: user.getEmail().getValue(),
      tenantId: user.getTenantId().getValue(),
      roles: user.getRoles(),
      actorType: user.isSuperadmin() ? 'platform_operator' : 'user',
      claims: {
        amr: [...amr],
        ...(effectiveClientId ? { client_id: effectiveClientId } : {}),
        ...(kycClaims ?? {}),
      },
    });

    if (!this.refreshSessionRepository) return { accessToken };

    const created = RefreshSession.create({
      userId: user.getId(),
      tenantId: user.getTenantId(),
      clientId: effectiveClientId || 'portal-web',
    });
    await this.refreshSessionRepository.save(created.session);
    return { accessToken, refreshToken: created.plainToken };
  }
}
