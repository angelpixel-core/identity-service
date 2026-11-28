import type { Request, Response, NextFunction } from 'express';
import type {
  SecurityAuditQueryFilters,
  SecurityAuditSeverity,
} from '../../../../../src/contexts/identity/application/ports/security/audit_logger';
import type { ListSecurityAuditEventsQueryHandler } from '../../../../../src/contexts/identity/application/queries/list_security_audit_events/handler';

const ALLOWED_SEVERITIES: ReadonlySet<string> = new Set([
  'INFO',
  'WARN',
  'ERROR',
  'ALERT',
  'CRITICAL',
]);

/**
 * REST Driver Controller: AuditController (US-19 & ADR-0009)
 * Expone la consulta e inspección en tiempo real de eventos canónicos de auditoría
 * de seguridad (PCI-DSS v4.0 Req 10.2/10.5 y SOC 2 CC6.8/CC7.2), protegida
 * exclusivamente para operadores del Root Tenant ('system' + rol 'superadmin').
 */
export class AuditController {
  constructor(
    private readonly listAuditEventsHandler: ListSecurityAuditEventsQueryHandler
  ) {}

  private parseQueryFilters(req: Request, res: Response): SecurityAuditQueryFilters | null {
    const tenantId =
      typeof req.query.tenantId === 'string' && req.query.tenantId.trim().length > 0
        ? req.query.tenantId.trim()
        : undefined;

    const rawSeverity =
      typeof req.query.severity === 'string' && req.query.severity.trim().length > 0
        ? req.query.severity.trim().toUpperCase()
        : undefined;

    if (rawSeverity && !ALLOWED_SEVERITIES.has(rawSeverity)) {
      res.status(400).json({
        error: 'invalid_severity',
        message: `Invalid severity '${rawSeverity}'. Allowed values: INFO, WARN, ERROR, ALERT, CRITICAL`,
      });
      return null;
    }

    const eventType =
      typeof req.query.eventType === 'string' && req.query.eventType.trim().length > 0
        ? req.query.eventType.trim().toUpperCase()
        : undefined;

    const traceId =
      typeof req.query.traceId === 'string' && req.query.traceId.trim().length > 0
        ? req.query.traceId.trim()
        : undefined;

    const rawLimit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 50;
    const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, rawLimit)) : 50;

    return {
      tenantId,
      severity: rawSeverity as SecurityAuditSeverity | undefined,
      eventType,
      traceId,
      limit,
    };
  }

  public getEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const filters = this.parseQueryFilters(req, res);
      if (!filters) return;

      const format =
        typeof req.query.format === 'string' && req.query.format.trim().length > 0
          ? req.query.format.trim().toLowerCase()
          : 'json';

      if (format !== 'json' && format !== 'ndjson') {
        res.status(400).json({
          error: 'invalid_format',
          message: `Invalid format '${format}'. Allowed values: json, ndjson`,
        });
        return;
      }

      const { events, bufferCapacity } = this.listAuditEventsHandler.execute(filters);

      if (format === 'ndjson') {
        res.status(200);
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        const payload = events.length > 0 ? `${events.map((e) => JSON.stringify(e)).join('\n')}\n` : '';
        res.send(payload);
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
        filters: {
          ...(filters.tenantId ? { tenantId: filters.tenantId } : {}),
          ...(filters.severity ? { severity: filters.severity } : {}),
          ...(filters.eventType ? { eventType: filters.eventType } : {}),
          ...(filters.traceId ? { traceId: filters.traceId } : {}),
          limit: filters.limit,
        },
        events,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  };

  public streamEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const filters = this.parseQueryFilters(req, res);
      if (!filters) return;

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
