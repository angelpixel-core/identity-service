import type { AsymmetricKeyProviderPort } from '../../../../../domain/ports/crypto/asymmetric_key_provider_port';
import type { SecurityAuditLoggerPort } from '../../../../ports/security/audit_logger_port';

export interface RotateSigningKeyDeps {
  readonly asymmetricKeyProvider: AsymmetricKeyProviderPort;
  readonly auditLogger?: SecurityAuditLoggerPort;
}

export interface RotateSigningKeyCommand {
  readonly keyId?: string;
  readonly gracePeriodMs?: number;
  readonly actorUserId?: string;
  readonly ip?: string;
  readonly requestId?: string;
  readonly correlationId?: string;
}
