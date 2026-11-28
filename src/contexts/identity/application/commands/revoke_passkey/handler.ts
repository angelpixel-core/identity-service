import { WebAuthnCredentialRepositoryPort } from '../../../domain/ports/repositories/webauthn_credential_repository_port';
import { TenantId } from '../../../domain/value_objects/tenant_id/value';
import { DomainValidationError } from '../../../domain/exceptions/user/error';
import { SecurityAuditLoggerPort } from '../../ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '../../../infrastructure/logging/memory_security_audit_logger';

export class RevokePasskeyCommandHandler {
  constructor(
    private readonly credentialRepository: WebAuthnCredentialRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger()
  ) {}

  public async execute(id: string, userId: string, tenantIdRaw: string): Promise<void> {
    const tenantId = TenantId.create(tenantIdRaw);
    const deleted = await this.credentialRepository.deleteByIdAndUser(id, userId, tenantId);
    if (!deleted) {
      const notFound = new DomainValidationError(`Passkey "${id}" not found`);
      (notFound as Error & { statusCode?: number }).statusCode = 404;
      throw notFound;
    }

    await this.auditLogger.logEvent({
      eventType: 'PASSKEY_REVOKED',
      severity: 'INFO',
      status: 'SUCCESS',
      tenantId: tenantId.getValue(),
      actor: { userId, type: 'USER' },
      timestamp: new Date(),
      details: { passkeyRecordId: id },
    });
  }
}
