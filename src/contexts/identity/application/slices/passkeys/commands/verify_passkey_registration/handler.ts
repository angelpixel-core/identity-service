import { randomUUID } from 'crypto';
import { WebAuthnCredential } from '@identity/domain/entities/webauthn_credential/entity';
import { WebAuthnCredentialRepositoryPort } from '@identity/domain/ports/repositories/webauthn_credential_repository_port';
import { TenantPolicy } from '@identity/domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '@identity/domain/ports/repositories/tenant_policy_repository_port';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { CacheProviderPort } from '@identity/application/ports/cache/cache_provider_port';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { WebAuthnVerifierPort } from '@identity/application/ports/security/webauthn_verifier_port';
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';
import { PasskeySummaryDTO, toPasskeySummaryDTO } from '@identity/application/slices/passkeys/dtos/dto';
import { VerifyPasskeyRegistrationCommand } from './command';

export type { VerifyPasskeyRegistrationCommand } from './command';

interface StoredRegistrationChallenge {
  readonly challenge: string;
  readonly rpID: string;
  readonly expectedOrigins: string[];
  readonly clientId?: string;
}

function challengeCacheKey(tenantId: string, userId: string): string {
  return `webauthn_reg:${tenantId}:${userId}`;
}

export class VerifyPasskeyRegistrationCommandHandler {
  constructor(
    private readonly credentialRepository: WebAuthnCredentialRepositoryPort,
    private readonly policyRepository: TenantPolicyRepositoryPort,
    private readonly verifier: WebAuthnVerifierPort,
    private readonly cacheProvider: CacheProviderPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger()
  ) {}

  private async verifyChallengeAndAttestation(cmd: VerifyPasskeyRegistrationCommand, tenantId: TenantId) {
    const cacheKey = challengeCacheKey(tenantId.getValue(), cmd.userId);
    const stored = await this.cacheProvider.get<StoredRegistrationChallenge>(cacheKey);
    await this.cacheProvider.delete(cacheKey);

    if (!stored) {
      await this.auditLogger.logEvent({
        eventType: 'PASSKEY_REGISTRATION_REJECTED',
        severity: 'WARN',
        status: 'FAILURE',
        tenantId: tenantId.getValue(),
        actor: { userId: cmd.userId, type: 'USER', ip: cmd.ip },
        timestamp: new Date(),
        reason: 'missing_or_expired_challenge',
      });
      throw new OAuth2AuthenticationError(
        'invalid_webauthn_challenge',
        'WebAuthn registration challenge is missing, expired, or already consumed',
        400
      );
    }

    let verification;
    try {
      verification = await this.verifier.verifyRegistrationResponse({
        response: cmd.response,
        expectedChallenge: stored.challenge,
        expectedOrigin: stored.expectedOrigins,
        expectedRPID: stored.rpID,
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'verification_error';
      await this.auditLogger.logEvent({
        eventType: 'PASSKEY_REGISTRATION_REJECTED',
        severity: 'WARN',
        status: 'FAILURE',
        tenantId: tenantId.getValue(),
        actor: { userId: cmd.userId, type: 'USER', ip: cmd.ip },
        timestamp: new Date(),
        reason,
      });
      throw new OAuth2AuthenticationError('invalid_webauthn_response', reason, 400);
    }

    if (!verification.verified || !verification.credentialId || !verification.publicKeyCose) {
      await this.auditLogger.logEvent({
        eventType: 'PASSKEY_REGISTRATION_REJECTED',
        severity: 'WARN',
        status: 'FAILURE',
        tenantId: tenantId.getValue(),
        actor: { userId: cmd.userId, type: 'USER', ip: cmd.ip },
        timestamp: new Date(),
        reason: 'attestation_verification_failed',
      });
      throw new OAuth2AuthenticationError('invalid_webauthn_response', 'WebAuthn registration response could not be verified', 400);
    }
    return verification;
  }

  public async execute(cmd: VerifyPasskeyRegistrationCommand): Promise<PasskeySummaryDTO> {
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

    const verification = await this.verifyChallengeAndAttestation(cmd, tenantId);

    const credential = WebAuthnCredential.create({
      id: randomUUID(),
      userId: cmd.userId,
      tenantId,
      credentialId: verification.credentialId!,
      publicKeyCose: verification.publicKeyCose!,
      counter: verification.counter ?? 0,
      transports: verification.transports ?? [],
      deviceType: verification.deviceType ?? 'singleDevice',
      backedUp: verification.backedUp ?? false,
    });

    await this.credentialRepository.save(credential);

    await this.auditLogger.logEvent({
      eventType: 'PASSKEY_REGISTERED',
      severity: 'INFO',
      status: 'SUCCESS',
      tenantId: tenantId.getValue(),
      actor: { userId: cmd.userId, type: 'USER', ip: cmd.ip },
      timestamp: new Date(),
      details: {
        credentialId: credential.getCredentialId(),
        deviceType: credential.getDeviceType(),
        backedUp: credential.isBackedUp(),
      },
    });

    return toPasskeySummaryDTO(credential);
  }
}
