import type { CanonicalSecurityAuditEvent } from '../../../../ports/security/audit_logger_port';

export interface ListSecurityAuditEventsResult {
  readonly events: CanonicalSecurityAuditEvent[];
  readonly bufferCapacity: number;
}
