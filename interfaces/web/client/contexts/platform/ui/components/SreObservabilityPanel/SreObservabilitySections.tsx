import { ProbeSnapshot } from '../../../data/platform.api';
import { M3Chip, M3JsonViewer } from '../../../../../design-system/components/M3Primitives';
import { GoldenSignalsSummary } from './sre_observability.helpers';

function CopyTraceIcon({ copied }: { copied: boolean }) {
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

export function SreTraceContextStrip({
  traceparent,
  copiedTrace,
  onCopyTraceId,
}: {
  traceparent: string;
  copiedTrace: boolean;
  onCopyTraceId: (traceId: string) => void;
}) {
  const extractedTraceId = traceparent.split('-')[1] ?? '';
  return (
    <section className="m3-governance-strip" aria-label="W3C Trace Context" data-testid="sre-traceparent">
      <div className="m3-governance-meta">
        <span className="m3-governance-meta__item">
          <span className="m3-governance-meta__label">
            W3C <code>traceparent</code>:
          </span>
          <code>{traceparent}</code>
        </span>
      </div>
      {extractedTraceId && (
        <span className="m3-trace-cell">
          <M3Chip label={`traceId: ${extractedTraceId.slice(0, 8)}…`} tone="neutral" />
          <button
            type="button"
            className="m3-copy-btn"
            onClick={() => onCopyTraceId(extractedTraceId)}
            title={copiedTrace ? '¡traceId copiado!' : 'Copiar traceId para Auditoría Forense'}
            aria-label="Copiar traceId"
            data-testid="sre-copy-trace-btn"
          >
            <CopyTraceIcon copied={copiedTrace} />
          </button>
        </span>
      )}
    </section>
  );
}

export function SreProbesCard({
  liveStatus,
  readyStatus,
  dbCheck,
  cacheCheck,
}: {
  liveStatus: number;
  readyStatus: number;
  dbCheck?: string;
  cacheCheck?: string;
}) {
  const isHealthy = liveStatus === 200 && readyStatus === 200;
  return (
    <section className="m3-posture-card" aria-label="Sondas Kubernetes">
      <div className="m3-posture-card__header">
        <h3 className="m3-posture-card__title">Sondas Kubernetes (US-22)</h3>
        <M3Chip label={isHealthy ? 'HEALTHY' : 'DEGRADED'} tone={isHealthy ? 'success' : 'error'} />
      </div>
      <dl className="m3-posture-list">
        <div className="m3-posture-row">
          <dt>Liveness</dt>
          <dd>
            <code>/health/live</code>
            <M3Chip label={`HTTP ${liveStatus}`} tone={liveStatus === 200 ? 'success' : 'error'} />
          </dd>
        </div>
        <div className="m3-posture-row">
          <dt>Readiness</dt>
          <dd>
            <code>/health/ready</code>
            <M3Chip label={`HTTP ${readyStatus}`} tone={readyStatus === 200 ? 'success' : 'error'} />
          </dd>
        </div>
        {dbCheck && (
          <div className="m3-posture-row">
            <dt>PostgreSQL</dt>
            <dd>
              <M3Chip label={dbCheck} tone={dbCheck === 'OK' ? 'success' : 'error'} />
            </dd>
          </div>
        )}
        {cacheCheck && (
          <div className="m3-posture-row">
            <dt>Redis Cache</dt>
            <dd>
              <M3Chip label={cacheCheck} tone={cacheCheck === 'OK' ? 'success' : 'error'} />
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

export function SreGoldenMetricsCard({
  goldenSignals,
  keyMetricsCount,
}: {
  goldenSignals: GoldenSignalsSummary;
  keyMetricsCount: number;
}) {
  const errorTone = goldenSignals.errorRequests > 0 ? 'warning' : 'success';
  return (
    <section className="m3-posture-card" aria-label="Métricas OpenMetrics">
      <div className="m3-posture-card__header">
        <h3 className="m3-posture-card__title">Métricas OpenMetrics (US-21)</h3>
        <M3Chip
          label={`${goldenSignals.normalizedRoutesCount} rutas · ${keyMetricsCount} series`}
          tone="primary"
        />
      </div>
      <dl className="m3-posture-list">
        <div className="m3-posture-row">
          <dt>Tráfico HTTP</dt>
          <dd>
            <M3Chip label={`${goldenSignals.totalRequests} req`} tone="success" />
            <code>GET /metrics</code>
          </dd>
        </div>
        <div className="m3-posture-row">
          <dt>Latencia Promedio</dt>
          <dd>{goldenSignals.avgLatencyMs}</dd>
        </div>
        <div className="m3-posture-row">
          <dt>Errores (4xx / 5xx)</dt>
          <dd>
            <M3Chip label={`${goldenSignals.errorRequests}`} tone={errorTone} />
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function SreSnapshotContent({
  snapshot,
  keyMetrics,
  goldenSignals,
  copiedTrace,
  onCopyTraceId,
}: {
  snapshot: ProbeSnapshot;
  keyMetrics: readonly string[];
  goldenSignals: GoldenSignalsSummary;
  copiedTrace: boolean;
  onCopyTraceId: (traceId: string) => void;
}) {
  const readyBody = snapshot.ready.body as
    | { readonly checks?: { readonly database?: string; readonly cache?: string } }
    | undefined;
  const checks = readyBody?.checks;

  return (
    <div className="m3-stack" data-testid="sre-observability-summary">
      <div className="m3-chip-row">
        <M3Chip
          label={`/health/live: HTTP ${snapshot.live.status}`}
          tone={snapshot.live.status === 200 ? 'success' : 'error'}
        />
        <M3Chip
          label={`/health/ready: HTTP ${snapshot.ready.status}`}
          tone={snapshot.ready.status === 200 ? 'success' : 'error'}
        />
        <M3Chip label="OpenMetrics / Prometheus" tone="primary" />
      </div>

      {snapshot.traceparent && (
        <SreTraceContextStrip
          traceparent={snapshot.traceparent}
          copiedTrace={copiedTrace}
          onCopyTraceId={onCopyTraceId}
        />
      )}

      <div className="m3-posture-grid">
        <SreProbesCard
          liveStatus={snapshot.live.status}
          readyStatus={snapshot.ready.status}
          dbCheck={checks?.database}
          cacheCheck={checks?.cache}
        />
        <SreGoldenMetricsCard goldenSignals={goldenSignals} keyMetricsCount={keyMetrics.length} />
      </div>

      <details className="m3-collapsible-json">
        <summary>Ver Estado de Sondas Kubernetes (JSON — /health/live &amp; /health/ready)</summary>
        <M3JsonViewer
          title="Estado de Sondas Kubernetes (/health/live & /health/ready)"
          data={{ live: snapshot.live.body, ready: snapshot.ready.body }}
          testId="sre-probes-json"
        />
      </details>

      <details className="m3-collapsible-json">
        <summary>Ver Métricas Clave (/metrics — {keyMetrics.length} muestras)</summary>
        <M3JsonViewer title="Métricas Clave (/metrics)" data={keyMetrics} testId="sre-metrics-viewer" />
      </details>
    </div>
  );
}
