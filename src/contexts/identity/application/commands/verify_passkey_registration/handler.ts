import { randomUUID } from 'crypto';
import { WebAuthnCredential } from '../../../domain/entities/webauthn_credential/entity';
import { WebAuthnCredentialRepositoryPort } from '../../../domain/ports/repositories/webauthn_credential_repository_port';
import { TenantPolicy } from '../../../domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '../../../domain/ports/repositories/tenant_policy_repository_port';
import { TenantId } from '../../../domain/value_objects/tenant_id/value';
import { OAuth2AuthenticationError } from '../../../domain/exceptions/oauth2/error';
import { CacheProviderPort } from '../../ports/cache/cache_provider_port';
import { SecurityAuditLoggerPort } from '../../ports/security/audit_logger_port';
import { WebAuthnVerifierPort } from '../../ports/security/webauthn_verifier_port';
import { InMemorySecurityAuditLogger } from '../../../infrastructure/logging/memory_security_audit_logger';
import { PasskeySummaryDTO, toPasskeySummaryDTO } from '../../dtos/passkey/dto';

interface StoredRegistrationChallenge {
  readonly challenge: string;
  readonly rpID: string;
  readonly expectedOrigins: string[];
  readonly clientId?: string;
}

function challengeCacheKey(tenantId: string, userId: string): string {
  return `webauthn_reg:${tenantId}:${userId}`;
}

export interface VerifyPasskeyRegistrationCommand {
  readonly userId: string;
  readonly tenantId: string;
  readonly response: unknown;
  readonly clientId?: string;
  readonly origin?: string;
  readonly ip?: string;
}

export class VerifyPasskeyRegistrationCommandHandler {
  constructor(
    private readonly credentialRepository: WebAuthnCredentialRepositoryPort,
    private readonly policyRepository: TenantPolicyRepositoryPort,
    private readonly verifier: WebAuthnVerifierPort,
    private readonly cacheProvider: CacheProviderPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger()
  ) {}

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

    const cacheKey = challengeCacheKey(tenantId.getValue(), cmd.userId);
    const stored = await this.cacheProvider.get<StoredRegistrationChallenge>(cacheKey);
    // Single-use: eliminar inmediatamente el reto antes de verificar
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
      throw new OAuth2AuthenticationError(
        'invalid_webauthn_response',
        'WebAuthn registration response could not be verified',
        400
      );
    }

    const credential = WebAuthnCredential.create({
      id: randomUUID(),
      userId: cmd.userId,
      tenantId,
      credentialId: verification.credentialId,
      publicKeyCose: verification.publicKeyCose,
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
