import type { CanonicalSecurityAuditEvent } from '@identity/application/ports/security/audit_logger_port';

export interface ListSecurityAuditEventsResult {
  readonly events: CanonicalSecurityAuditEvent[];
  readonly bufferCapacity: number;
}
