import { useEffect, useState } from 'react';
import { AuthSession } from '../../../../identity/domain/types';
import {
  fetchVaultSecretsStatus,
  rotateVaultSigningKey,
  SecretsStatusPayload,
} from '../../../data/platform.api';
import {
  M3AlertBanner,
  M3Button,
  M3Card,
} from '../../../../../design-system/components/M3Primitives';
import { VaultRotationCard, VaultStatusSection } from './VaultAndRotationSections';

export type { SecretsStatusPayload };

export interface VaultAndRotationPanelProps {
  session: AuthSession;
}

/**
 * Panel de Bóveda Criptográfica & Rotación en Caliente (US-16 & US-17).
 * Nunca expone material privado en claro y exige confirmación explícita para rotar llaves.
 */
export function VaultAndRotationPanel({ session }: VaultAndRotationPanelProps) {
  const [vaultStatus, setVaultStatus] = useState<SecretsStatusPayload | null>(null);
  const [requestedKeyId, setRequestedKeyId] = useState<string>('');
  const [confirmRotation, setConfirmRotation] = useState<boolean>(false);
  const [rotationResult, setRotationResult] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const loadStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      setVaultStatus(await fetchVaultSecretsStatus(session));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error consultando bóveda');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, [session.token]);

  const handleRotateSigningKey = async () => {
    if (!confirmRotation) return;
    setLoading(true);
    setError(null);
    try {
      const result = await rotateVaultSigningKey(session, requestedKeyId);
      setRotationResult(result);
      setConfirmRotation(false);
      setRequestedKeyId('');
      await loadStatus();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error ejecutando rotación');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="m3-stack">
      <M3Card variant="outlined">
        <div className="m3-toolbar">
          <div>
            <h2>Bóveda Criptográfica &amp; Rotación Sin Downtime</h2>
            <p className="m3-muted">
              Metadatos activos RSA-2048 (<code>US-16</code>) y postura TLS de base de datos (<code>US-17</code>) sin secretos en claro.
            </p>
          </div>
          <M3Button variant="tonal" onClick={loadStatus} disabled={loading}>
            Refrescar Bóveda
          </M3Button>
        </div>

        {error && <M3AlertBanner severity="error" title="Error de Bóveda" message={error} />}

        {vaultStatus && <VaultStatusSection vaultStatus={vaultStatus} />}
      </M3Card>

      <VaultRotationCard
        requestedKeyId={requestedKeyId}
        confirmRotation={confirmRotation}
        loading={loading}
        rotationResult={rotationResult}
        onRequestedKeyIdChange={setRequestedKeyId}
        onConfirmRotationChange={setConfirmRotation}
        onRotate={handleRotateSigningKey}
      />
    </div>
  );
}
