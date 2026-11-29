import {
  CanonicalSecurityAuditEvent,
  SecurityAuditLoggerPort,
  SecurityAuditQueryFilters,
  matchesAuditFilters,
} from '@identity/application/ports/security/audit_logger_port';
import { resolveBufferCapacity } from '@identity/application/slices/governance_security/services/capabilities';
import type { ListSecurityAuditEventsResult } from './dto';

export type { ListSecurityAuditEventsQuery } from './query';
export type { ListSecurityAuditEventsResult } from './dto';

/**
 * Query Handler: ListSecurityAuditEvents (US-19 & ADR-0009)
 * Encapsula la consulta del ring-buffer de auditoría y la suscripción filtrada para SSE.
 */
export class ListSecurityAuditEventsQueryHandler {
  constructor(private readonly auditLogger: SecurityAuditLoggerPort) {}

  public execute(filters: SecurityAuditQueryFilters): ListSecurityAuditEventsResult {
    const events =
      typeof this.auditLogger.getRecentEvents === 'function'
        ? this.auditLogger.getRecentEvents(filters)
        : [];

    const bufferCapacity = resolveBufferCapacity(this.auditLogger, 500);

    return {
      events,
      bufferCapacity,
    };
  }

  public subscribe(
    filters: SecurityAuditQueryFilters,
    onEvent: (event: CanonicalSecurityAuditEvent) => void
  ): () => void {
    if (typeof this.auditLogger.subscribe !== 'function') {
      return () => {};
    }

    return this.auditLogger.subscribe((event) => {
      if (!matchesAuditFilters(event, filters)) return;
      onEvent(event);
    });
  }
}
