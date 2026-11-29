import { SecretsStatusPayload } from '../../../data/platform.api';
import {
  M3Button,
  M3Card,
  M3Chip,
  M3JsonViewer,
  M3TextField,
} from '../../../../../design-system/components/M3Primitives';

export function VaultStatusSection({ vaultStatus }: { vaultStatus: SecretsStatusPayload }) {
  const ssl = vaultStatus.databasePool.ssl;
  const sslLabel = ssl?.enabled ? 'SSL ON' : 'SSL OFF';
  const sslTone = ssl?.enabled ? 'success' : 'neutral';
  const caValidation = ssl?.rejectUnauthorized ? 'Strict (rejectUnauthorized)' : 'Permissive';

  return (
    <div className="m3-stack" data-testid="vault-status-summary">
      <div className="m3-chip-row">
        <M3Chip label={`Active Key: ${vaultStatus.signingKeys.activeKeyId}`} tone="primary" />
        <M3Chip label={`JWKS Keys: ${vaultStatus.signingKeys.jwksKeysCount}`} tone="success" />
        <M3Chip label={`Pool Gen: ${vaultStatus.databasePool.activeGeneration}`} tone="neutral" />
      </div>

      <div className="m3-posture-grid">
        <section className="m3-posture-card" aria-label="Llaves de Firma RSA-2048">
          <div className="m3-posture-card__header">
            <h3 className="m3-posture-card__title">Llaves de Firma RSA-2048</h3>
            <M3Chip label={vaultStatus.status} tone="success" />
          </div>
          <dl className="m3-posture-list">
            <div className="m3-posture-row">
              <dt>Llave Activa</dt>
              <dd>
                <code className="m3-mono-truncate" title={vaultStatus.signingKeys.activeKeyId}>
                  {vaultStatus.signingKeys.activeKeyId}
                </code>
              </dd>
            </div>
            <div className="m3-posture-row">
              <dt>Llaves en JWKS</dt>
              <dd>
                <M3Chip label={`${vaultStatus.signingKeys.jwksKeysCount} activas`} tone="success" />
                <span>({vaultStatus.signingKeys.retainedKeysCount} retenidas)</span>
              </dd>
            </div>
            <div className="m3-posture-row">
              <dt>Endpoint JWKS</dt>
              <dd>
                <code>{vaultStatus.signingKeys.jwksEndpoint}</code>
              </dd>
            </div>
            <div className="m3-posture-row">
              <dt>KIDs Expuestos</dt>
              <dd>
                <code className="m3-mono-truncate" title={vaultStatus.signingKeys.exposedKids.join(', ')}>
                  {vaultStatus.signingKeys.exposedKids.join(', ')}
                </code>
              </dd>
            </div>
          </dl>
        </section>

        <section className="m3-posture-card" aria-label="Pool PostgreSQL y TLS">
          <div className="m3-posture-card__header">
            <h3 className="m3-posture-card__title">Pool PostgreSQL &amp; TLS</h3>
            <M3Chip label={`Gen ${vaultStatus.databasePool.activeGeneration}`} tone="primary" />
          </div>
          <dl className="m3-posture-list">
            <div className="m3-posture-row">
              <dt>Modo del Pool</dt>
              <dd>
                <code>{vaultStatus.databasePool.mode}</code>
              </dd>
            </div>
            <div className="m3-posture-row">
              <dt>TLS en Tránsito</dt>
              <dd>
                <M3Chip label={sslLabel} tone={sslTone} />
                <span>{ssl?.minVersion ?? 'TLSv1.2'}</span>
              </dd>
            </div>
            <div className="m3-posture-row">
              <dt>Validación CA</dt>
              <dd>{caValidation}</dd>
            </div>
          </dl>
        </section>
      </div>

      <details className="m3-collapsible-json">
        <summary>Ver Snapshot JSON técnico (GET /api/v1/secrets/status)</summary>
        <M3JsonViewer
          title="Metadatos de Llaves y Pool (GET /api/v1/secrets/status)"
          data={vaultStatus}
          testId="vault-status-json"
        />
      </details>
    </div>
  );
}

export function VaultRotationCard({
  requestedKeyId,
  confirmRotation,
  loading,
  rotationResult,
  onRequestedKeyIdChange,
  onConfirmRotationChange,
  onRotate,
}: {
  requestedKeyId: string;
  confirmRotation: boolean;
  loading: boolean;
  rotationResult: unknown;
  onRequestedKeyIdChange: (value: string) => void;
  onConfirmRotationChange: (checked: boolean) => void;
  onRotate: () => void;
}) {
  return (
    <M3Card variant="tonal">
      <h3>
        Rotación Controlada de Llave de Firma (<code>POST /api/v1/secrets/rotate-signing-key</code>)
      </h3>
      <div className="m3-stack">
        <M3TextField
          id="rotate-key-id"
          label="Nuevo Key ID (opcional)"
          placeholder="kid_rsa_custom_2026"
          value={requestedKeyId}
          onChange={(e) => onRequestedKeyIdChange(e.target.value)}
          helperText="Si se omite, el servidor genera un kid_rsa_* único automáticamente."
        />

        <label className="m3-checkbox-row">
          <input
            type="checkbox"
            checked={confirmRotation}
            onChange={(e) => onConfirmRotationChange(e.target.checked)}
            data-testid="confirm-rotation-checkbox"
          />
          <span>Confirmo rotar la llave RSA activa manteniendo la llave previa en JWKS durante el periodo de gracia.</span>
        </label>

        <div>
          <M3Button
            variant="filled"
            disabled={!confirmRotation || loading}
            onClick={onRotate}
          >
            Ejecutar Rotación de Llave
          </M3Button>
        </div>

        {Boolean(rotationResult) && (
          <M3JsonViewer
            title="Resultado de Rotación"
            data={rotationResult}
            testId="vault-rotation-result"
          />
        )}
      </div>
    </M3Card>
  );
}
