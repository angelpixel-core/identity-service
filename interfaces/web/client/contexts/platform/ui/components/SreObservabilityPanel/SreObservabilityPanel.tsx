import { useEffect, useState } from 'react';
import { fetchSreProbeSnapshot, ProbeSnapshot } from '../../../data/platform.api';
import {
  M3AlertBanner,
  M3Button,
  M3Card,
} from '../../../../../design-system/components/M3Primitives';
import { extractGoldenSignals, extractKeyMetrics } from './sre_observability.helpers';
import { SreSnapshotContent } from './SreObservabilitySections';

export type { ProbeSnapshot };

/**
 * Panel de Observabilidad SRE en Vivo (US-20, US-21, US-22).
 */
export function SreObservabilityPanel() {
  const [snapshot, setSnapshot] = useState<ProbeSnapshot | null>(null);
  const [copiedTrace, setCopiedTrace] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const handleCopyTraceId = async (traceId: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(traceId);
      }
      setCopiedTrace(true);
      setTimeout(() => setCopiedTrace(false), 1500);
    } catch {
      // No-op defensivo
    }
  };

  const refreshTelemetry = async () => {
    setLoading(true);
    setError(null);
    const sessionTraceparent = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
    try {
      setSnapshot(await fetchSreProbeSnapshot(sessionTraceparent));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error consultando telemetría SRE');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshTelemetry();
  }, []);

  return (
    <div className="m3-stack">
      <M3Card variant="outlined">
        <div className="m3-toolbar">
          <div>
            <h2>
              Observabilidad SRE en Vivo (<code>US-20</code>, <code>US-21</code>, <code>US-22</code>)
            </h2>
            <p className="m3-muted">
              Sondas Kubernetes (<code>/health/live</code>, <code>/health/ready</code>), métricas Prometheus (<code>/metrics</code>) y correlación W3C.
            </p>
          </div>
          <M3Button variant="filled" onClick={refreshTelemetry} disabled={loading}>
            {loading ? 'Consultando...' : 'Refrescar Telemetría'}
          </M3Button>
        </div>

        {error && <M3AlertBanner severity="error" title="Error SRE" message={error} />}

        {snapshot && (
          <SreSnapshotContent
            snapshot={snapshot}
            keyMetrics={extractKeyMetrics(snapshot.metricsRaw)}
            goldenSignals={extractGoldenSignals(snapshot.metricsRaw)}
            copiedTrace={copiedTrace}
            onCopyTraceId={(traceId) => void handleCopyTraceId(traceId)}
          />
        )}
      </M3Card>
    </div>
  );
}
