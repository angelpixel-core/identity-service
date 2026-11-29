import type { Request, Response, NextFunction } from 'express';
import type {
  CanonicalSecurityAuditEvent,
  SecurityAuditQueryFilters,
  SecurityAuditSeverity,
} from '../../../../../src/contexts/identity/application/ports/security/audit_logger_port';
import type { ListSecurityAuditEventsQueryHandler } from '../../../../../src/contexts/identity/application/slices/governance_security/queries/list_security_audit_events/handler';
import {
  ALLOWED_AUDIT_FORMATS,
  ALLOWED_AUDIT_SEVERITIES,
  AuditEventsQuerySchema,
} from './audit.schemas';

const SEVERITY_SET: ReadonlySet<string> = new Set(ALLOWED_AUDIT_SEVERITIES);
const FORMAT_SET: ReadonlySet<string> = new Set(ALLOWED_AUDIT_FORMATS);

function buildActiveFilterSummary(filters: SecurityAuditQueryFilters) {
  return {
    ...(filters.tenantId ? { tenantId: filters.tenantId } : {}),
    ...(filters.severity ? { severity: filters.severity } : {}),
    ...(filters.eventType ? { eventType: filters.eventType } : {}),
    ...(filters.traceId ? { traceId: filters.traceId } : {}),
    limit: filters.limit,
  };
}

function sendNdjsonResponse(res: Response, events: readonly CanonicalSecurityAuditEvent[]): void {
  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  const payload = events.length > 0 ? `${events.map((e) => JSON.stringify(e)).join('\n')}\n` : '';
  res.send(payload);
}

/**
 * REST Driver Controller: AuditController (US-19 & ADR-0009)
 * Expone la consulta e inspección en tiempo real de eventos canónicos de auditoría
 * de seguridad (PCI-DSS v4.0 Req 10.2/10.5 y SOC 2 CC6.8/CC7.2), protegida
 * exclusivamente para operadores del Root Tenant ('system' + rol 'superadmin').
 */
export class AuditController {
  constructor(private readonly listAuditEventsHandler: ListSecurityAuditEventsQueryHandler) {}

  private parseQueryParams(
    req: Request,
    res: Response
  ): { filters: SecurityAuditQueryFilters; format: string } | null {
    const parsed = AuditEventsQuerySchema.parse(req.query);

    if (parsed.severity && !SEVERITY_SET.has(parsed.severity)) {
      res.status(400).json({
        error: 'invalid_severity',
        message: `Invalid severity '${parsed.severity}'. Allowed values: INFO, WARN, ERROR, ALERT, CRITICAL`,
      });
      return null;
    }

    if (!FORMAT_SET.has(parsed.format)) {
      res.status(400).json({
        error: 'invalid_format',
        message: `Invalid format '${parsed.format}'. Allowed values: json, ndjson`,
      });
      return null;
    }

    return {
      format: parsed.format,
      filters: {
        tenantId: parsed.tenantId,
        severity: parsed.severity as SecurityAuditSeverity | undefined,
        eventType: parsed.eventType,
        traceId: parsed.traceId,
        limit: parsed.limit,
      },
    };
  }

  public getEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = this.parseQueryParams(req, res);
      if (!parsed) return;
      const { filters, format } = parsed;

      const { events, bufferCapacity } = this.listAuditEventsHandler.execute(filters);
      if (format === 'ndjson') {
        sendNdjsonResponse(res, events);
        return;
      }

      res.status(200).json({
        status: 'ACTIVE',
        source: 'IN_PROCESS_SECURITY_AUDIT_RING_BUFFER',
        retentionPolicy: {
          inProcessBufferMax: bufferCapacity,
          cloudWormRetentionDays: 365,
          targetTable: 'IdentitySecurityAudit_CL',
        },
        count: events.length,
        filters: buildActiveFilterSummary(filters),
        events,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  };

  public streamEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = this.parseQueryParams(req, res);
      if (!parsed) return;
      const { filters } = parsed;

      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }
      res.write(': connected\n\n');

      const unsubscribe = this.listAuditEventsHandler.subscribe(filters, (event) => {
        res.write(`event: audit\ndata: ${JSON.stringify(event)}\n\n`);
      });

      const heartbeat = setInterval(() => {
        res.write(': heartbeat\n\n');
      }, 25000);

      req.on('close', () => {
        clearInterval(heartbeat);
        unsubscribe();
        res.end();
      });
    } catch (error) {
      next(error);
    }
  };
}
