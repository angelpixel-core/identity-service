import { WebAuthnCredentialRepositoryPort } from '../../../domain/ports/repositories/webauthn_credential_repository_port';
import { TenantPolicy } from '../../../domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '../../../domain/ports/repositories/tenant_policy_repository_port';
import { RefreshSession } from '../../../domain/entities/refresh_session/aggregate';
import { RefreshSessionRepositoryPort } from '../../../domain/ports/repositories/refresh_session_repository_port';
import { TenantId } from '../../../domain/value_objects/tenant_id/value';
import { OAuth2AuthenticationError } from '../../../domain/exceptions/oauth2/error';
import { CacheProviderPort } from '../../ports/cache/cache_provider_port';
import { SecurityAuditLoggerPort } from '../../ports/security/audit_logger_port';
import { TokenProviderPort } from '../../ports/security/token_provider_port';
import { WebAuthnVerifierPort } from '../../ports/security/webauthn_verifier_port';
import { UserRepositoryPort } from '../../../domain/ports/repositories/user_repository_port';
import { InMemorySecurityAuditLogger } from '../../../infrastructure/logging/memory_security_audit_logger';
import { KycClaimsResolver } from '../../services/kyc_claims_resolver';

interface StoredAuthChallenge {
  readonly challenge: string;
  readonly rpID: string;
  readonly expectedOrigins: string[];
  readonly clientId?: string;
}

function authChallengeKey(tenantId: string, challenge: string): string {
  return `webauthn_auth:${tenantId}:${challenge}`;
}

function extractChallengeFromResponse(response: unknown): string | null {
  if (!response || typeof response !== 'object') return null;
  const r = response as Record<string, any>;
  if (typeof r.challenge === 'string' && r.challenge.trim()) {
    return r.challenge.trim();
  }
  const clientDataJSON = r.response?.clientDataJSON;
  if (typeof clientDataJSON === 'string' && clientDataJSON.trim()) {
    try {
      const padded = clientDataJSON.replace(/-/g, '+').replace(/_/g, '/');
      const parsed = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
      if (typeof parsed?.challenge === 'string') {
        return parsed.challenge;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export interface VerifyPasskeyAuthenticationCommand {
  readonly tenantId: string;
  readonly response: unknown;
  readonly challenge?: string;
  readonly clientId?: string;
  readonly origin?: string;
  readonly ip?: string;
}

export interface PasskeyAuthSuccessDTO {
  readonly accessToken: string;
  readonly refreshToken?: string;
  readonly userId: string;
  readonly email: string;
  readonly tenantId: string;
  readonly roles: readonly string[];
  readonly amr: readonly string[];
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

    const challenge = cmd.challenge?.trim() || extractChallengeFromResponse(cmd.response);
    if (!challenge) {
      await this.auditLogger.logEvent({
        eventType: 'PASSKEY_AUTH_FAILED',
        severity: 'WARN',
        status: 'FAILURE',
        tenantId: tenantId.getValue(),
        ip: cmd.ip,
        timestamp: new Date(),
        reason: 'missing_challenge',
      });
      throw new OAuth2AuthenticationError('invalid_grant', 'Missing WebAuthn challenge', 401);
    }

    const key = authChallengeKey(tenantId.getValue(), challenge);
    const stored = await this.cacheProvider.get<StoredAuthChallenge>(key);
    await this.cacheProvider.delete(key);

    if (!stored) {
      await this.auditLogger.logEvent({
        eventType: 'PASSKEY_AUTH_FAILED',
        severity: 'WARN',
        status: 'FAILURE',
        tenantId: tenantId.getValue(),
        ip: cmd.ip,
        timestamp: new Date(),
        reason: 'expired_or_consumed_challenge',
      });
      throw new OAuth2AuthenticationError(
        'invalid_grant',
        'WebAuthn authentication challenge expired or already consumed',
        401
      );
    }

    const rawResponse = (cmd.response ?? {}) as Record<string, any>;
    const credentialId = typeof rawResponse.id === 'string' ? rawResponse.id : '';
    const credential = credentialId
      ? await this.credentialRepository.findByCredentialId(credentialId, tenantId)
      : null;

    if (!credential) {
      await this.auditLogger.logEvent({
        eventType: 'PASSKEY_AUTH_FAILED',
        severity: 'WARN',
        status: 'FAILURE',
        tenantId: tenantId.getValue(),
        ip: cmd.ip,
        timestamp: new Date(),
        reason: 'credential_not_found',
      });
      throw new OAuth2AuthenticationError('invalid_grant', 'Unknown Passkey credential', 401);
    }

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
      await this.auditLogger.logEvent({
        eventType: 'PASSKEY_AUTH_FAILED',
        severity: 'WARN',
        status: 'FAILURE',
        tenantId: tenantId.getValue(),
        actor: { userId: credential.getUserId(), type: 'USER', ip: cmd.ip },
        timestamp: new Date(),
        reason: err instanceof Error ? err.message : 'assertion_verification_failed',
      });
      throw new OAuth2AuthenticationError('invalid_grant', 'Passkey verification failed', 401);
    }

    if (!verification.verified) {
      await this.auditLogger.logEvent({
        eventType: 'PASSKEY_AUTH_FAILED',
        severity: 'WARN',
        status: 'FAILURE',
        tenantId: tenantId.getValue(),
        actor: { userId: credential.getUserId(), type: 'USER', ip: cmd.ip },
        timestamp: new Date(),
        reason: 'assertion_not_verified',
      });
      throw new OAuth2AuthenticationError('invalid_grant', 'Passkey verification failed', 401);
    }

    try {
      credential.recordAssertionCounter(verification.newCounter);
    } catch {
      await this.auditLogger.logEvent({
        eventType: 'PASSKEY_CLONE_DETECTED',
        severity: 'CRITICAL',
        status: 'DENIED',
        tenantId: tenantId.getValue(),
        actor: { userId: credential.getUserId(), type: 'USER', ip: cmd.ip },
        timestamp: new Date(),
        reason: 'sign_count_regression',
        details: {
          credentialId: credential.getCredentialId(),
          storedCounter: credential.getCounter(),
          receivedCounter: verification.newCounter,
        },
      });
      throw new OAuth2AuthenticationError(
        'invalid_grant',
        'Passkey clone detected (signCount regression)',
        401
      );
    }

    await this.credentialRepository.save(credential);

    const user = await this.userRepository.findById(credential.getUserId(), tenantId);
    if (!user) {
      throw new OAuth2AuthenticationError('invalid_grant', 'User account not found', 401);
    }

    const amr = ['hwk', 'user'] as const;
    const effectiveClientId = cmd.clientId ?? stored.clientId;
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

    let refreshToken: string | undefined;
    if (this.refreshSessionRepository) {
      const created = RefreshSession.create({
        userId: user.getId(),
        tenantId: user.getTenantId(),
        clientId: effectiveClientId || 'portal-web',
      });
      await this.refreshSessionRepository.save(created.session);
      refreshToken = created.plainToken;
    }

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
}
