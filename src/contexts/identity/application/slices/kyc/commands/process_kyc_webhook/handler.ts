import { createHmac, timingSafeEqual } from 'crypto';
import { UserKycVerificationRepositoryPort } from '@identity/domain/ports/repositories/user_kyc_verification_repository_port';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { DomainValidationError } from '@identity/domain/exceptions/user/error';
import { ResourceNotFoundError } from '@identity/domain/exceptions/resource/error';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';
import { KycStatusDTO, toKycStatusDTO } from '@identity/application/slices/kyc/dtos/dto';
import { ProcessKycWebhookCommand } from './command';

export type { ProcessKycWebhookCommand } from './command';
export type { ProcessKycWebhookResult } from './dto';

export class ProcessKycWebhookCommandHandler {
  constructor(
    private readonly kycRepository: UserKycVerificationRepositoryPort,
    private readonly webhookSecret: string | undefined,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger()
  ) {}

  private verifyHmacSignature(rawBody: string, signatureHeader?: string): boolean {
    if (!this.webhookSecret || !this.webhookSecret.trim()) {
      return false;
    }
    if (!signatureHeader || !signatureHeader.trim()) {
      return false;
    }

    const receivedHex = signatureHeader.trim().replace(/^sha256=/i, '').toLowerCase();
    if (!/^[0-9a-f]+$/i.test(receivedHex) || receivedHex.length !== 64) {
      return false;
    }

    const expectedHex = createHmac('sha256', this.webhookSecret)
      .update(rawBody, 'utf8')
      .digest('hex');

    const a = Buffer.from(receivedHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  public async execute(cmd: ProcessKycWebhookCommand): Promise<KycStatusDTO> {
    const tenantId = TenantId.create(cmd.tenantId);

    if (!this.verifyHmacSignature(cmd.rawBody, cmd.signatureHeader)) {
      await this.auditLogger.logEvent({
        eventType: 'KYC_WEBHOOK_SIGNATURE_INVALID',
        severity: 'ALERT',
        status: 'DENIED',
        tenantId: tenantId.getValue(),
        ip: cmd.ip,
        timestamp: new Date(),
        reason: this.webhookSecret ? 'hmac_mismatch' : 'webhook_secret_not_configured',
        details: { providerRef: cmd.providerRef },
      });
      throw new OAuth2AuthenticationError(
        'invalid_signature',
        'Invalid or missing KYC webhook HMAC signature',
        401
      );
    }

    const verification = await this.kycRepository.findByProviderRef(cmd.providerRef, tenantId);
    if (!verification) {
      throw new ResourceNotFoundError(
        `KYC verification with providerRef "${cmd.providerRef}" not found`
      );
    }

    if (cmd.verdict === 'VERIFIED') {
      const expiresAt = cmd.expiresAt ? new Date(cmd.expiresAt) : null;
      verification.markVerified(expiresAt);
    } else if (cmd.verdict === 'REJECTED') {
      verification.markRejected();
    } else {
      throw new DomainValidationError(`Unsupported KYC verdict "${String(cmd.verdict)}"`);
    }

    await this.kycRepository.save(verification);

    await this.auditLogger.logEvent({
      eventType: 'KYC_VERIFICATION_UPDATED',
      severity: 'INFO',
      status: 'SUCCESS',
      tenantId: tenantId.getValue(),
      actor: { userId: verification.getUserId(), type: 'SYSTEM', ip: cmd.ip },
      timestamp: new Date(),
      details: {
        providerRef: cmd.providerRef,
        status: verification.getStatus(),
        level: verification.getLevel(),
      },
    });

    return toKycStatusDTO(verification);
  }
}
