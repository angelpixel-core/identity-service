import { useEffect, useState } from 'react';
import {
  M3AlertBanner,
  M3Button,
  M3Chip,
} from '../../../../../design-system/components/M3Primitives';
import {
  fetchKycStatus,
  KycStatusSnapshot,
  startKycVerificationSession,
} from '../../../data/kyc.api';
import { AuthSession } from '../../../domain/types';
import { KycBadgeStatus } from '../UserProfileCard';

export type { KycStatusSnapshot };

export interface KycVerificationPanelProps {
  readonly session: AuthSession;
  readonly kycMinLevel?: string;
  readonly kycRequired?: boolean;
  readonly onStatusChange?: (status: KycBadgeStatus) => void;
}

const KYC_CHIP_TONES: Record<KycBadgeStatus, 'success' | 'warning' | 'error' | 'neutral'> = {
  VERIFIED: 'success',
  PENDING: 'warning',
  REJECTED: 'error',
  UNVERIFIED: 'neutral',
};

async function probeCameraPermissionSilently(): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    stream.getTracks().forEach((t) => t.stop());
  } catch {
    // Fallback limpio a flujo determinista cuando no hay cámara o permisos
  }
}

function KycFeedbackBanners({ error, notice }: { error: string | null; notice: string | null }) {
  return (
    <>
      {error && (
        <M3AlertBanner severity="error" title="Error KYC" message={error} testId="kyc-error" />
      )}
      {notice && (
        <M3AlertBanner
          severity="info"
          title="Sesión KYC en Curso"
          message={notice}
          testId="kyc-session-notice"
        />
      )}
    </>
  );
}

/**
 * Panel de Verificación KYC / Prueba de Vida en /auth -> Cuenta (US-37).
 * Delega la captura al adaptador externo (Zero-Biometric-PII).
 */
export function KycVerificationPanel({
  session,
  kycMinLevel = 'basic',
  kycRequired = false,
  onStatusChange,
}: KycVerificationPanelProps) {
  const [snapshot, setSnapshot] = useState<KycStatusSnapshot | null>(null);
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = async () => {
    try {
      const next = await fetchKycStatus(session);
      if (next) {
        setSnapshot(next);
        onStatusChange?.(next.status);
      }
    } catch {
      // ignore offline/mocked environments
    }
  };

  useEffect(() => {
    void loadStatus();
  }, [session.token, session.tenantId]);

  const handleStartKyc = async () => {
    setStarting(true);
    setError(null);
    setNotice(null);
    try {
      await probeCameraPermissionSilently();
      const created = await startKycVerificationSession(session, kycMinLevel);
      setSnapshot(created);
      onStatusChange?.(created.status);
      setNotice(
        `Sesión KYC iniciada (${created.providerRef ?? 'pending'}). Completa la verificación con el proveedor.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error iniciando verificación KYC');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div
      className="m3-card m3-card--outlined"
      style={{ padding: '1rem', marginTop: '1rem' }}
      data-testid="kyc-verification-panel"
    >
      <div className="m3-row-between" style={{ marginBottom: '0.75rem' }}>
        <div>
          <h3 style={{ fontSize: '0.95rem', marginBottom: '0.2rem' }}>
            Verificación de Identidad (KYC)
          </h3>
          <p className="m3-workspace-subtitle">
            {kycRequired
              ? `Requerida por la política del tenant (nivel: ${kycMinLevel}).`
              : 'Verificación de identidad desacoplada (Zero-Biometric-PII).'}
          </p>
        </div>
        {snapshot?.status !== 'VERIFIED' && (
          <M3Button
            variant="tonal"
            onClick={handleStartKyc}
            disabled={starting}
            data-testid="start-kyc-btn"
          >
            {starting ? 'Iniciando...' : 'Iniciar Verificación KYC'}
          </M3Button>
        )}
      </div>

      {snapshot && (
        <div className="m3-cluster" style={{ marginBottom: '0.5rem' }}>
          <M3Chip
            label={`Estado: ${snapshot.status}`}
            tone={KYC_CHIP_TONES[snapshot.status] ?? 'neutral'}
            testId="kyc-panel-status-chip"
          />
          <M3Chip label={`Nivel: ${snapshot.level}`} tone="neutral" />
        </div>
      )}

      <KycFeedbackBanners error={error} notice={notice} />
    </div>
  );
}
