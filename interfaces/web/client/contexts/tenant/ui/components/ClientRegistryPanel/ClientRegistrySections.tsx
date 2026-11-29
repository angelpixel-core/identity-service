import {
  M3Button,
  M3Chip,
  M3JsonViewer,
  M3TextField,
} from '../../../../../design-system/components/M3Primitives';
import { ClientBindingPreview, SafeOAuthClient } from '../../../data/tenant.api';

export interface OneTimeSecretNoticeData {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly secretGraceExpiresAt?: string | null;
  readonly actionLabel: string;
}

export function OneTimeSecretBanner({
  secretNotice,
  copiedSecret,
  onCopySecret,
  onDismiss,
}: {
  secretNotice: OneTimeSecretNoticeData;
  copiedSecret: boolean;
  onCopySecret: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      className="m3-card m3-card--tonal"
      style={{ padding: '1rem' }}
      data-testid="client-secret-once-banner"
    >
      <div className="m3-panel-header">
        <div>
          <strong>{secretNotice.actionLabel}</strong>{' '}
          <code>({secretNotice.clientId})</code>
          <p className="m3-workspace-subtitle" style={{ marginTop: '0.25rem' }}>
            Guarda este <code>client_secret</code> ahora; no volverá a mostrarse en claro.
            {secretNotice.secretGraceExpiresAt && (
              <> Gracia dual hasta {secretNotice.secretGraceExpiresAt}.</>
            )}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <M3Button variant="outlined" onClick={onCopySecret}>
            {copiedSecret ? 'Copiado' : 'Copiar Secreto'}
          </M3Button>
          <M3Button variant="outlined" onClick={onDismiss}>
            Ocultar
          </M3Button>
        </div>
      </div>
      <pre
        style={{
          marginTop: '0.6rem',
          padding: '0.5rem 0.75rem',
          borderRadius: 'var(--md-sys-shape-corner-small)',
          background: 'var(--md-sys-color-surface)',
          border: '1px solid var(--md-sys-color-outline-variant)',
          overflowX: 'auto',
          fontFamily: 'var(--md-sys-typescale-font-mono)',
          fontSize: '0.82rem',
        }}
      >
        {secretNotice.clientSecret}
      </pre>
    </div>
  );
}

function ClientBindingsSummary({
  tenantId,
  bindings,
}: {
  tenantId: string;
  bindings: readonly ClientBindingPreview[];
}) {
  const formatted =
    bindings.length === 0
      ? 'Ninguno'
      : bindings
          .map((b) => `${b.customDomain ?? b.tenantId} (${b.isActive ? 'activo' : 'inactivo'})`)
          .join(', ');

  return (
    <div className="m3-workspace-subtitle" style={{ marginTop: '0.35rem' }}>
      Bindings ({tenantId}): {formatted}
    </div>
  );
}

export function ClientRegistryItemCard({
  client,
  tenantId,
  isBusy,
  bindings,
  onToggleStatus,
  onRotateSecret,
  onInspectBindings,
}: {
  client: SafeOAuthClient;
  tenantId: string;
  isBusy: boolean;
  bindings?: readonly ClientBindingPreview[];
  onToggleStatus: (client: SafeOAuthClient) => void;
  onRotateSecret: (client: SafeOAuthClient) => void;
  onInspectBindings: (clientId: string) => void;
}) {
  const profileLabel = client.clientProfile ?? client.clientType;
  const statusLabel = client.isActive ? `${profileLabel} · ACTIVE` : `${profileLabel} · SUSPENDED`;

  return (
    <div className="m3-card m3-card--outlined" style={{ padding: '1rem' }}>
      <div className="m3-panel-header">
        <div>
          <strong>{client.clientName}</strong> <code>({client.clientId})</code>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <M3Chip label={statusLabel} tone={client.isActive ? 'primary' : 'neutral'} />
          <M3Button
            variant="outlined"
            onClick={() => onToggleStatus(client)}
            disabled={isBusy}
            data-testid={`toggle-client-${client.clientId}`}
          >
            {client.isActive ? 'Suspender' : 'Reactivar'}
          </M3Button>
          {client.clientType === 'confidential' && (
            <M3Button
              variant="outlined"
              onClick={() => onRotateSecret(client)}
              disabled={isBusy}
              data-testid={`rotate-secret-${client.clientId}`}
            >
              Rotar Secreto
            </M3Button>
          )}
          <M3Button
            variant="outlined"
            onClick={() => onInspectBindings(client.clientId)}
            data-testid={`view-bindings-${client.clientId}`}
          >
            Dominios
          </M3Button>
        </div>
      </div>
      <p className="m3-workspace-subtitle" style={{ marginTop: '0.35rem' }}>
        Origins: {client.allowedOrigins.join(', ') || '—'} · Scopes: {client.scopes.join(' ')}
      </p>
      {bindings && (
        <div data-testid={`tenant-bindings-${client.clientId}`}>
          <ClientBindingsSummary tenantId={tenantId} bindings={bindings} />
        </div>
      )}
    </div>
  );
}

export function ClientOriginProbeSection({
  validateClientId,
  validateOrigin,
  validating,
  validationResult,
  validationTrace,
  onClientIdChange,
  onOriginChange,
  onValidate,
}: {
  validateClientId: string;
  validateOrigin: string;
  validating: boolean;
  validationResult: unknown;
  validationTrace: string | null;
  onClientIdChange: (value: string) => void;
  onOriginChange: (value: string) => void;
  onValidate: () => void;
}) {
  return (
    <>
      <div className="m3-card m3-card--tonal" style={{ padding: '1rem' }}>
        <h3 style={{ fontSize: '0.95rem', marginBottom: '0.75rem' }}>
          Validador en Vivo de Origen CORS
        </h3>
        <div className="m3-grid-2">
          <M3TextField
            id="cors-client-id"
            label="Client ID"
            value={validateClientId}
            onChange={(e) => onClientIdChange(e.target.value)}
          />
          <M3TextField
            id="cors-origin"
            label="Origin"
            value={validateOrigin}
            onChange={(e) => onOriginChange(e.target.value)}
          />
        </div>
        <div style={{ marginTop: '0.75rem' }}>
          <M3Button variant="filled" onClick={onValidate} disabled={validating}>
            Validar Origen CORS
          </M3Button>
        </div>
      </div>

      {validationResult !== null && (
        <M3JsonViewer
          title="Resultado Validación CORS"
          badge={validationTrace ?? 'CORS'}
          data={validationResult}
          testId="cors-validation-viewer"
        />
      )}
    </>
  );
}
