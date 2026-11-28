import {
  CanonicalSecurityAuditEvent,
  SecurityAuditEvent,
  SecurityAuditLoggerPort,
  SecurityAuditQueryFilters,
  matchesAuditFilters,
} from '../../application/ports/security/audit_logger_port';
import { buildCanonicalAuditEvent } from '../../application/services/audit_event_builder';
import type { TraceContextReaderPort } from '../../../shared/domain/tracing/trace_context_reader_port';
import { correlationTraceContextReader } from '../../../shared/infrastructure/tracing/correlation_context_storage';

export { matchesAuditFilters };

export type AuditLogFailureStage = 'build' | 'serialize' | 'listener' | 'write' | 'stream';

export interface AuditLogFailureContext {
  readonly stage: AuditLogFailureStage;
  readonly error: unknown;
  readonly eventType?: string;
  readonly tenantId?: string;
}

export interface ConsoleSecurityAuditLoggerOptions {
  readonly outputStream?: NodeJS.WritableStream;
  readonly errorStream?: NodeJS.WritableStream;
  readonly maxRecentEvents?: number;
  readonly traceContextReader?: TraceContextReaderPort;
  readonly onError?: (context: AuditLogFailureContext) => void;
}

const DEFAULT_MAX_RECENT_EVENTS = 500;

function formatErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function createSafeJsonReplacer(): (key: string, value: unknown) => unknown {
  const seen = new WeakSet<object>();
  return (_key: string, value: unknown): unknown => {
    if (typeof value === 'bigint') {
      return value.toString();
    }
    if (typeof value === 'object' && value !== null) {
      if (seen.has(value)) {
        return '[Circular]';
      }
      seen.add(value);
    }
    return value;
  };
}

function resolveSafeIsoTimestamp(timestamp: Date | undefined): string {
  if (timestamp instanceof Date && !Number.isNaN(timestamp.getTime())) {
    return timestamp.toISOString();
  }
  return new Date().toISOString();
}

function buildDegradedAuditPayload(event: SecurityAuditEvent, error: unknown): Record<string, unknown> {
  return {
    timestamp: resolveSafeIsoTimestamp(event.timestamp),
    logType: 'SECURITY_AUDIT',
    eventType: event.eventType,
    severity: 'ALERT',
    tenantId: event.tenantId,
    action: 'audit_fallback_emitted',
    status: 'FAILURE',
    details: {
      fallbackReason: formatErrorMessage(error),
    },
  };
}

function tryStringifyWithReplacer(value: unknown): { ok: true; json: string } | { ok: false; error: unknown } {
  try {
    return { ok: true, json: JSON.stringify(value, createSafeJsonReplacer()) };
  } catch (error) {
    return { ok: false, error };
  }
}

/**
 * Secondary Adapter: ConsoleSecurityAuditLogger
 * Emite eventos de auditoría de seguridad bancaria en formato estructurado NDJSON
 * directamente a stdout (12-Factor App) para recolección por Azure Monitor / Fluentbit,
 * reteniendo un ring-buffer inmutable acotado en memoria para inspección operativa (US-19).
 * Cumplimiento: PCI-DSS v4.0 Req 10.2 / 10.5 y SOC 2 CC7.2.
 */
export class ConsoleSecurityAuditLogger implements SecurityAuditLoggerPort {
  private readonly outputStream: NodeJS.WritableStream;
  private readonly errorStream: NodeJS.WritableStream;
  private readonly maxRecentEvents: number;
  private readonly traceContextReader: TraceContextReaderPort;
  private readonly onError?: (context: AuditLogFailureContext) => void;
  private readonly recentEvents: CanonicalSecurityAuditEvent[] = [];
  private readonly listeners = new Set<(event: CanonicalSecurityAuditEvent) => void>();

  constructor(options?: ConsoleSecurityAuditLoggerOptions) {
    this.outputStream = options?.outputStream ?? process.stdout;
    this.errorStream = options?.errorStream ?? process.stderr;
    this.maxRecentEvents = Math.max(1, options?.maxRecentEvents ?? DEFAULT_MAX_RECENT_EVENTS);
    this.traceContextReader = options?.traceContextReader ?? correlationTraceContextReader;
    this.onError = options?.onError;

    this.attachStreamErrorHandler();
  }

  public async logEvent(event: SecurityAuditEvent): Promise<void> {
    const canonicalEvent = this.buildEventSafely(event);
    if (!canonicalEvent) {
      return;
    }

    this.recordRecentEvent(canonicalEvent);
    this.notifyListeners(canonicalEvent);

    const ndjson = this.serializeSafely(canonicalEvent, event);
    this.writeLine(ndjson, event);
  }

  public subscribe(listener: (event: CanonicalSecurityAuditEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getRecentEvents(filters?: SecurityAuditQueryFilters): CanonicalSecurityAuditEvent[] {
    const limit = Math.min(200, Math.max(1, filters?.limit ?? 50));
    const matched: CanonicalSecurityAuditEvent[] = [];
    for (let i = this.recentEvents.length - 1; i >= 0 && matched.length < limit; i -= 1) {
      const ev = this.recentEvents[i];
      if (!ev || !matchesAuditFilters(ev, filters)) continue;
      matched.push(ev);
    }
    return matched;
  }

  public getBufferCapacity(): number {
    return this.maxRecentEvents;
  }

  private attachStreamErrorHandler(): void {
    const stream = this.outputStream as NodeJS.WritableStream & {
      listenerCount?: (eventName: string) => number;
    };
    if (typeof stream.on !== 'function') {
      return;
    }
    if (typeof stream.listenerCount === 'function' && stream.listenerCount('error') > 0) {
      return;
    }
    stream.on('error', (error: unknown) => {
      this.reportFailure({ stage: 'stream', error });
    });
  }

  private buildEventSafely(event: SecurityAuditEvent): CanonicalSecurityAuditEvent | null {
    try {
      return buildCanonicalAuditEvent(event, this.traceContextReader);
    } catch (error) {
      this.reportFailure({
        stage: 'build',
        error,
        eventType: event.eventType,
        tenantId: event.tenantId,
      });
      const fallback = tryStringifyWithReplacer(buildDegradedAuditPayload(event, error));
      if (fallback.ok) {
        this.writeLine(fallback.json, event);
      }
      return null;
    }
  }

  private recordRecentEvent(canonicalEvent: CanonicalSecurityAuditEvent): void {
    this.recentEvents.push(canonicalEvent);
    if (this.recentEvents.length > this.maxRecentEvents) {
      this.recentEvents.shift();
    }
  }

  private notifyListeners(canonicalEvent: CanonicalSecurityAuditEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(canonicalEvent);
      } catch (error) {
        this.reportFailure({
          stage: 'listener',
          error,
          eventType: canonicalEvent.eventType,
          tenantId: canonicalEvent.tenantId,
        });
      }
    }
  }

  private serializeSafely(
    canonicalEvent: CanonicalSecurityAuditEvent,
    rawEvent: SecurityAuditEvent
  ): string {
    try {
      return JSON.stringify(canonicalEvent);
    } catch (primaryError) {
      this.reportFailure({
        stage: 'serialize',
        error: primaryError,
        eventType: canonicalEvent.eventType,
        tenantId: canonicalEvent.tenantId,
      });

      const safeAttempt = tryStringifyWithReplacer(canonicalEvent);
      if (safeAttempt.ok) {
        return safeAttempt.json;
      }

      this.reportFailure({
        stage: 'serialize',
        error: safeAttempt.error,
        eventType: canonicalEvent.eventType,
        tenantId: canonicalEvent.tenantId,
      });

      const degraded = tryStringifyWithReplacer(buildDegradedAuditPayload(rawEvent, safeAttempt.error));
      return degraded.ok ? degraded.json : '{"logType":"SECURITY_AUDIT","action":"audit_fallback_emitted","status":"FAILURE"}';
    }
  }

  private writeLine(ndjson: string, eventMeta: Pick<SecurityAuditEvent, 'eventType' | 'tenantId'>): void {
    try {
      this.outputStream.write(`${ndjson}\n`, (error) => {
        if (error) {
          this.reportFailure({
            stage: 'write',
            error,
            eventType: eventMeta.eventType,
            tenantId: eventMeta.tenantId,
          });
        }
      });
    } catch (error) {
      this.reportFailure({
        stage: 'write',
        error,
        eventType: eventMeta.eventType,
        tenantId: eventMeta.tenantId,
      });
    }
  }

  private reportFailure(failure: AuditLogFailureContext): void {
    if (this.onError) {
      try {
        this.onError(failure);
      } catch {
        // Fail-safe: un callback de diagnóstico defectuoso no debe propagar errores
      }
    }

    try {
      const diagnostic = JSON.stringify({
        logType: 'AUDIT_LOGGER_DIAGNOSTIC',
        stage: failure.stage,
        eventType: failure.eventType,
        tenantId: failure.tenantId,
        message: formatErrorMessage(failure.error),
        timestamp: new Date().toISOString(),
      });
      this.errorStream.write(`${diagnostic}\n`);
    } catch {
      // Última línea de defensa si stderr/errorStream tampoco está disponible
    }
  }
}
