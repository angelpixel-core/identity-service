import { WebAuthnCredentialRepositoryPort } from '../../../../../domain/ports/repositories/webauthn_credential_repository_port';
import { TenantId } from '../../../../../domain/value_objects/tenant_id/value';
import { DomainValidationError } from '../../../../../domain/exceptions/user/error';
import { SecurityAuditLoggerPort } from '../../../../ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '../../../../../infrastructure/logging/memory_security_audit_logger';
import { RevokePasskeyCommand } from './command';

export type { RevokePasskeyCommand } from './command';

export class RevokePasskeyCommandHandler {
  constructor(
    private readonly credentialRepository: WebAuthnCredentialRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger()
  ) {}

  public async execute(
    idOrCmd: string | RevokePasskeyCommand,
    userId?: string,
    tenantIdRaw?: string
  ): Promise<void> {
    const id = typeof idOrCmd === 'string' ? idOrCmd : idOrCmd.id;
    const resolvedUserId = typeof idOrCmd === 'string' ? userId! : idOrCmd.userId;
    const resolvedTenant = typeof idOrCmd === 'string' ? tenantIdRaw! : idOrCmd.tenantId;

    const tenantId = TenantId.create(resolvedTenant);
    const deleted = await this.credentialRepository.deleteByIdAndUser(id, resolvedUserId, tenantId);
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
      actor: { userId: resolvedUserId, type: 'USER' },
      timestamp: new Date(),
      details: { passkeyRecordId: id },
    });
  }
}
