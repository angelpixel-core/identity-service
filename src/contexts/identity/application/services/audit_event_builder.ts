import {
  SecurityAuditEvent,
  CanonicalSecurityAuditEvent,
  SecurityAuditSeverity,
  SecurityAuditStatus,
} from '../ports/security/audit_logger_port';
import { sanitizeAuditDetails } from '@identity/domain/services/audit_sanitizer';
import type { TraceContextReaderPort } from '@shared/domain/tracing/trace_context_reader_port';

/**
 * Mapeo canónico de eventos legacy en snake_case a tipos bancarios en mayúsculas.
 */
const EVENT_TYPE_MAP: Record<string, string> = {
  client_authenticated: 'AUTH_LOGIN_SUCCESS',
  client_authentication_failed: 'AUTH_LOGIN_FAILURE',
  cross_tenant_violation: 'CROSS_TENANT_VIOLATION',
  code_reuse_violation: 'CODE_REUSE_VIOLATION',
  pkce_verification_failed: 'PKCE_VERIFICATION_FAILED',
  refresh_token_reuse_detected: 'REFRESH_TOKEN_REUSE_DETECTED',
  federation_callback_processed: 'FEDERATION_CALLBACK_PROCESSED',
  federation_callback_failed: 'FEDERATION_CALLBACK_FAILED',
  secret_rotation_success: 'SECRET_ROTATION_SUCCESS',
  secret_rotation_failure: 'SECRET_ROTATION_FAILURE',
};

/**
 * Mapeo de requerimientos PCI-DSS v4.0 por tipo de evento de seguridad.
 * - 10.2.1: Acceso / Autenticación de usuarios y aplicaciones.
 * - 10.2.5: Verificación de mecanismos de identificación y autorización (tokens, tenants, códigos).
 * - 10.2.6: Inicialización de bitácoras de auditoría y ciclo de vida de claves criptográficas.
 */
const DEFAULT_PCI_MAP: Record<string, string> = {
  AUTH_LOGIN_SUCCESS: '10.2.1',
  AUTH_LOGIN_FAILURE: '10.2.1',
  TOKEN_ISSUED: '10.2.5',
  TOKEN_REVOKED: '10.2.5',
  REFRESH_ROTATED: '10.2.5',
  CROSS_TENANT_VIOLATION: '10.2.5',
  CLIENT_ORIGIN_DENIED: '10.2.5',
  CODE_REUSE_VIOLATION: '10.2.5',
  PKCE_VERIFICATION_FAILED: '10.2.5',
  REFRESH_TOKEN_REUSE_DETECTED: '10.2.5',
  FEDERATION_CALLBACK_PROCESSED: '10.2.1',
  FEDERATION_CALLBACK_FAILED: '10.2.1',
  SECRET_ROTATION_SUCCESS: '10.2.6',
  SECRET_ROTATION_FAILURE: '10.2.6',
};

function isFailureOrViolationEvent(canonicalEventType: string): boolean {
  return (
    canonicalEventType.endsWith('_FAILURE') ||
    canonicalEventType.includes('VIOLATION') ||
    canonicalEventType.includes('DENIED') ||
    canonicalEventType.includes('REUSE') ||
    canonicalEventType.includes('FAILED')
  );
}

function resolveSeverity(rawSeverity: SecurityAuditSeverity | undefined, canonicalEventType: string): SecurityAuditSeverity {
  if (rawSeverity) {
    return rawSeverity;
  }
  if (canonicalEventType === 'CROSS_TENANT_VIOLATION') {
    return 'ALERT';
  }
  if (isFailureOrViolationEvent(canonicalEventType)) {
    return 'WARN';
  }
  return 'INFO';
}

function resolveStatus(rawStatus: SecurityAuditStatus | undefined, canonicalEventType: string): SecurityAuditStatus {
  if (rawStatus) {
    return rawStatus;
  }
  if (canonicalEventType.includes('DENIED') || canonicalEventType === 'CROSS_TENANT_VIOLATION') {
    return 'DENIED';
  }
  if (isFailureOrViolationEvent(canonicalEventType)) {
    return 'FAILURE';
  }
  return 'SUCCESS';
}

function resolveTraceMetadata(
  rawTrace: SecurityAuditEvent['trace'],
  traceContextReader?: TraceContextReaderPort
): CanonicalSecurityAuditEvent['trace'] {
  const active = traceContextReader?.current();
  const pick = <K extends keyof NonNullable<SecurityAuditEvent['trace']>>(key: K) =>
    rawTrace?.[key] ?? active?.[key];
  const requestId = pick('requestId');
  return Object.freeze({
    requestId,
    correlationId: pick('correlationId') ?? requestId,
    traceId: pick('traceId'),
    spanId: pick('spanId'),
    traceparent: pick('traceparent'),
  });
}

function buildCanonicalCompliance(
  raw: SecurityAuditEvent,
  canonicalEventType: string
): CanonicalSecurityAuditEvent['compliance'] {
  return Object.freeze({
    pciRequirement: raw.compliance?.pciRequirement ?? DEFAULT_PCI_MAP[canonicalEventType] ?? '10.2.1',
    soc2Criteria: raw.compliance?.soc2Criteria ?? 'CC7.2',
    retentionCategory: raw.compliance?.retentionCategory ?? 'AUDIT_IMMUTABLE',
  });
}

function buildSanitizedDetails(raw: SecurityAuditEvent): Record<string, unknown> {
  const mergedDetails = {
    ...(raw.reason ? { reason: raw.reason } : {}),
    ...(raw.metadata ?? {}),
    ...(raw.details ?? {}),
  };
  return Object.freeze(sanitizeAuditDetails(mergedDetails));
}

function buildCanonicalActor(raw: SecurityAuditEvent): CanonicalSecurityAuditEvent['actor'] {
  return Object.freeze({
    userId: raw.actor?.userId ?? raw.clientId,
    type: raw.actor?.type ?? (raw.clientId ? 'CLIENT' : 'SYSTEM'),
    ip: raw.actor?.ip ?? raw.ip,
  });
}

/**
 * Application Service: buildCanonicalAuditEvent
 * Transforma un evento de auditoría en un CanonicalSecurityAuditEvent enriquecido,
 * inmutable y completamente conforme con PCI-DSS v4.0 Req 10.2/10.5 y SOC 2 CC7.2.
 */
export function buildCanonicalAuditEvent(
  raw: SecurityAuditEvent,
  traceContextReader?: TraceContextReaderPort
): CanonicalSecurityAuditEvent {
  const canonicalEventType = EVENT_TYPE_MAP[raw.eventType] ?? raw.eventType;
  const trace = resolveTraceMetadata(raw.trace, traceContextReader);

  return Object.freeze({
    timestamp: raw.timestamp ? raw.timestamp.toISOString() : new Date().toISOString(),
    logType: 'SECURITY_AUDIT',
    eventType: canonicalEventType,
    severity: resolveSeverity(raw.severity, canonicalEventType),
    tenantId: raw.tenantId,
    actor: buildCanonicalActor(raw),
    trace,
    compliance: buildCanonicalCompliance(raw, canonicalEventType),
    action: raw.action ?? canonicalEventType.toLowerCase(),
    status: resolveStatus(raw.status, canonicalEventType),
    details: buildSanitizedDetails(raw),
  });
}

/**
 * Inyectable OO wrapper de buildCanonicalAuditEvent desacoplado mediante TraceContextReaderPort.
 */
export class AuditEventBuilder {
  constructor(private readonly traceContextReader?: TraceContextReaderPort) {}

  public build(raw: SecurityAuditEvent): CanonicalSecurityAuditEvent {
    return buildCanonicalAuditEvent(raw, this.traceContextReader);
  }
}
