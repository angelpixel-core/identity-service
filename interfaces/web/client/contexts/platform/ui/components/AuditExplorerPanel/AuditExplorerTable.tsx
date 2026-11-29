import { M3Chip } from '../../../../../design-system/components/M3Primitives';
import { AuditEventRecord } from '../../../data/platform.api';

export const PAGE_SIZE_OPTIONS = [5, 10, 20, 30, 50] as const;

export const KNOWN_SEVERITIES = ['INFO', 'WARN', 'ERROR', 'ALERT', 'CRITICAL'] as const;

export const KNOWN_EVENT_TYPES = [
  'AUTH_LOGIN_SUCCESS',
  'AUTH_LOGIN_FAILURE',
  'TOKEN_ISSUED',
  'TOKEN_REVOKED',
  'REFRESH_ROTATED',
  'CROSS_TENANT_VIOLATION',
  'CLIENT_ORIGIN_DENIED',
  'SECRET_ROTATION_SUCCESS',
  'SECRET_ROTATION_FAILURE',
  'FEDERATION_CALLBACK_PROCESSED',
  'FEDERATION_CALLBACK_FAILED',
  'PLATFORM_OPERATOR_CROSS_TENANT_ACTION',
] as const;

export function appendStreamedEvent(
  prev: readonly AuditEventRecord[],
  incoming: AuditEventRecord
): readonly AuditEventRecord[] {
  const incomingKey = `${incoming.timestamp ?? ''}|${incoming.eventType}|${incoming.traceId ?? incoming.trace?.traceId ?? ''}`;
  const exists = prev.some(
    (item) =>
      `${item.timestamp ?? ''}|${item.eventType}|${item.traceId ?? item.trace?.traceId ?? ''}` ===
      incomingKey
  );
  if (exists) return prev;
  return [incoming, ...prev].slice(0, 50);
}

export function AuditPaginationFooter({
  totalEvents,
  startIdx,
  pageSize,
  safePage,
  totalPages,
  onPageSizeChange,
  onPageChange,
}: {
  totalEvents: number;
  startIdx: number;
  pageSize: number;
  safePage: number;
  totalPages: number;
  onPageSizeChange: (size: number) => void;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="m3-table-footer">
      <span>
        {totalEvents === 0
          ? 'Mostrando 0 de 0 recientes.'
          : `Mostrando ${startIdx + 1}–${Math.min(startIdx + pageSize, totalEvents)} de ${totalEvents} recientes.`}
      </span>

      <div className="m3-pagination">
        <label htmlFor="audit-page-size">Filas:</label>
        <select
          id="audit-page-size"
          className="m3-page-select"
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>

        {pageSize < 50 && (
          <>
            <button
              type="button"
              className="m3-page-btn"
              onClick={() => onPageChange(Math.max(1, safePage - 1))}
              disabled={safePage <= 1}
              aria-label="Página anterior"
            >
              ◀
            </button>
            <span>
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              className="m3-page-btn"
              onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
              disabled={safePage >= totalPages}
              aria-label="Página siguiente"
            >
              ▶
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function resolveSeverityTone(severity: string): 'error' | 'warning' | 'neutral' {
  if (severity === 'CRITICAL' || severity === 'ALERT') return 'error';
  return severity === 'WARN' ? 'warning' : 'neutral';
}

function resolveStatusTone(status: string): 'error' | 'success' {
  return status === 'DENIED' || status === 'FAILURE' ? 'error' : 'success';
}

function CopyIcon({ copied }: { copied: boolean }) {
  if (copied) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 6L9 17l-5-5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function AuditTraceCell({
  traceId,
  copiedTraceId,
  onCopyTraceId,
}: {
  traceId?: string;
  copiedTraceId: string | null;
  onCopyTraceId: (traceId: string) => void;
}) {
  if (!traceId) return <>—</>;
  const isCopied = copiedTraceId === traceId;
  return (
    <span className="m3-trace-cell">
      <code className="m3-trace-short" title={traceId}>
        {traceId}
      </code>
      <button
        type="button"
        className="m3-copy-btn"
        onClick={() => onCopyTraceId(traceId)}
        title={isCopied ? '¡Copiado!' : 'Copiar Trace ID'}
        aria-label={`Copiar Trace ID ${traceId}`}
      >
        <CopyIcon copied={isCopied} />
      </button>
    </span>
  );
}

function AuditEventRow({
  event,
  copiedTraceId,
  onCopyTraceId,
}: {
  event: AuditEventRecord;
  copiedTraceId: string | null;
  onCopyTraceId: (traceId: string) => void;
}) {
  const traceId = event.traceId ?? event.trace?.traceId;
  const formattedTime = event.timestamp ? event.timestamp.replace('T', ' ').slice(0, 19) : '—';

  return (
    <tr>
      <td>
        <M3Chip label={event.severity} tone={resolveSeverityTone(event.severity)} />
      </td>
      <td>
        <code>{event.eventType}</code>
      </td>
      <td>
        <M3Chip label={event.status} tone={resolveStatusTone(event.status)} />
      </td>
      <td>{event.tenantId ?? '—'}</td>
      <td>
        <AuditTraceCell
          traceId={traceId}
          copiedTraceId={copiedTraceId}
          onCopyTraceId={onCopyTraceId}
        />
      </td>
      <td className="m3-muted">{formattedTime}</td>
    </tr>
  );
}

export function AuditExplorerTable({
  visibleEvents,
  sortOrder,
  copiedTraceId,
  onToggleSort,
  onCopyTraceId,
}: {
  visibleEvents: readonly AuditEventRecord[];
  sortOrder: 'asc' | 'desc';
  copiedTraceId: string | null;
  onToggleSort: () => void;
  onCopyTraceId: (traceId: string) => void;
}) {
  return (
    <div className="m3-audit-table-wrap">
      <table className="m3-audit-table">
        <thead>
          <tr>
            <th>Severidad</th>
            <th>Evento</th>
            <th>Estado</th>
            <th>Tenant</th>
            <th>Trace ID</th>
            <th>
              <button
                type="button"
                className="m3-sort-btn"
                onClick={onToggleSort}
                aria-label="Ordenar por Timestamp"
              >
                <span>Timestamp</span>
                <span aria-hidden="true">{sortOrder === 'desc' ? '↓' : '↑'}</span>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {visibleEvents.length === 0 ? (
            <tr>
              <td colSpan={6} className="m3-muted" style={{ textAlign: 'center', padding: '1.25rem' }}>
                No se encontraron eventos para los filtros actuales.
              </td>
            </tr>
          ) : (
            visibleEvents.map((ev, index) => (
              <AuditEventRow
                key={`${ev.eventType}-${ev.timestamp ?? index}-${index}`}
                event={ev}
                copiedTraceId={copiedTraceId}
                onCopyTraceId={onCopyTraceId}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
