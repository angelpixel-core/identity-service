import {
  M3AlertBanner,
  M3Button,
  M3Chip,
  M3TextField,
} from '../../../../../design-system/components/M3Primitives';
import {
  FederatedCallbackResult,
  FederationStatusPayload,
} from '../../../data/auth_portal.api';
import type { DynamicFederatedProviderSummary } from './FederationPanel';

function ProviderStatusRow({
  label,
  configured,
  testId,
  unconfiguredHint,
}: {
  label: string;
  configured: boolean;
  testId: string;
  unconfiguredHint: string;
}) {
  const titleText = configured ? 'Configurado (Live)' : unconfiguredHint;
  return (
    <div className="m3-status-row" role="row">
      <span className="m3-status-label" role="cell">
        {label}
      </span>
      <span
        className={`m3-status-dot ${configured ? 'm3-status-dot--live' : 'm3-status-dot--offline'}`}
        role="cell"
        data-testid={testId}
        title={titleText}
        aria-label={`${label}: ${titleText}`}
      />
    </div>
  );
}

export function FederationStatusSection({
  providerStatus,
}: {
  providerStatus: FederationStatusPayload;
}) {
  const googleConfigured = providerStatus.providers.google.configured;
  const msConfigured = providerStatus.providers.microsoft.configured;

  return (
    <div className="m3-stack" data-testid="federation-provider-status">
      <div className="m3-status-table" role="table" aria-label="Estado de proveedores OIDC">
        <ProviderStatusRow
          label="Google OIDC"
          configured={googleConfigured}
          testId="federation-status-google"
          unconfiguredHint="Emulador Dev (sin GOOGLE_CLIENT_ID)"
        />
        <ProviderStatusRow
          label="Microsoft Entra ID"
          configured={msConfigured}
          testId="federation-status-microsoft"
          unconfiguredHint="Emulador Dev (sin MICROSOFT_CLIENT_ID)"
        />
      </div>
      {(!googleConfigured || !msConfigured) && (
        <M3AlertBanner
          severity="info"
          title="Modo Emulador Dev Local"
          message="No hay credenciales OIDC reales configuradas en .env; el backend usa el emulador local con los códigos configurados en VITE_FEDERATION_DEV_CODE_*."
        />
      )}
    </div>
  );
}

export function FederationProviderButtons({
  federatedProviders,
  busy,
  onStartLogin,
}: {
  federatedProviders?: readonly DynamicFederatedProviderSummary[];
  busy: boolean;
  onStartLogin: (providerId: string) => void;
}) {
  if (federatedProviders && federatedProviders.length > 0) {
    return (
      <div className="m3-actions-row">
        {federatedProviders.map((item) => (
          <M3Button
            key={item.id}
            variant="outlined"
            onClick={() => onStartLogin(item.id)}
            disabled={busy}
            data-testid={`fed-login-${item.id}`}
          >
            Continuar con {item.displayName}
          </M3Button>
        ))}
      </div>
    );
  }

  return (
    <div className="m3-actions-row">
      <M3Button variant="outlined" onClick={() => onStartLogin('google')} disabled={busy}>
        Continuar con Google
      </M3Button>
      <M3Button variant="outlined" onClick={() => onStartLogin('microsoft')} disabled={busy}>
        Continuar con Microsoft Entra ID
      </M3Button>
    </div>
  );
}

export function FederationLabSection({
  allLiveConfigured,
  redirectUri,
  authCode,
  stateToken,
  provider,
  busy,
  onRedirectUriChange,
  onAuthCodeChange,
  onStateTokenChange,
  onProcessCallback,
}: {
  allLiveConfigured: boolean;
  redirectUri: string;
  authCode: string;
  stateToken: string;
  provider: string;
  busy: boolean;
  onRedirectUriChange: (val: string) => void;
  onAuthCodeChange: (val: string) => void;
  onStateTokenChange: (val: string) => void;
  onProcessCallback: () => void;
}) {
  return (
    <details className="m3-lab-details" open={!allLiveConfigured}>
      <summary>Laboratorio OIDC / Callback Manual</summary>
      <div className="m3-stack" style={{ marginTop: '0.75rem' }}>
        <M3TextField
          id="fed-redirect-uri"
          label="Redirect URI"
          value={redirectUri}
          onChange={(e) => onRedirectUriChange(e.target.value)}
        />
        <div className="m3-grid-2">
          <M3TextField
            id="fed-code"
            label="Authorization Code"
            value={authCode}
            onChange={(e) => onAuthCodeChange(e.target.value)}
          />
          <M3TextField
            id="fed-state"
            label="Anti-CSRF State"
            value={stateToken}
            onChange={(e) => onStateTokenChange(e.target.value)}
          />
        </div>
        <div>
          <M3Button variant="filled" onClick={onProcessCallback} disabled={busy || !stateToken}>
            Procesar Callback JIT ({provider})
          </M3Button>
        </div>
      </div>
    </details>
  );
}

function getProvisioningLabel(federatedResult: FederatedCallbackResult): string {
  if (federatedResult.isNewUser) return 'Aprovisionamiento JIT (Nuevo Usuario)';
  return federatedResult.linked ? 'Account Linking (Vinculado)' : 'Identidad Federada Existente';
}

function FederationAvatar({ picture, displayName }: { picture?: string; displayName: string }) {
  if (picture) {
    return (
      <img
        src={picture}
        alt={displayName}
        referrerPolicy="no-referrer"
        style={{ width: '48px', height: '48px', borderRadius: '999px', objectFit: 'cover' }}
      />
    );
  }
  return (
    <div
      style={{
        width: '48px',
        height: '48px',
        borderRadius: '999px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 600,
        background: 'var(--md-sys-color-primary-container, #d3e3fd)',
        color: 'var(--md-sys-color-on-primary-container, #041e49)',
      }}
    >
      {displayName.slice(0, 1).toUpperCase()}
    </div>
  );
}

function resolveTenantFromResult(result: FederatedCallbackResult, fallbackTenantId: string): string {
  return result.user?.tenantId ?? result.statePayload?.tenantId ?? fallbackTenantId;
}

function resolveCardMetadata(
  activeProfile: NonNullable<FederatedCallbackResult['userProfile']>,
  federatedResult: FederatedCallbackResult | null,
  fallbackTenantId: string
) {
  const result = federatedResult ?? {};
  const resolvedTenant = resolveTenantFromResult(result, fallbackTenantId);
  const displayName = activeProfile.name || activeProfile.email || 'Federated user';
  const providerLabel = activeProfile.provider === 'microsoft' ? 'Microsoft Entra ID' : 'Google OIDC';
  const verifiedLabel = activeProfile.emailVerified ? 'Correo Verificado' : 'Correo No Verificado';
  const verifiedTone = activeProfile.emailVerified ? ('success' as const) : ('warning' as const);
  const provisioningLabel = typeof result.isNewUser === 'boolean' ? getProvisioningLabel(result) : null;
  return { resolvedTenant, displayName, providerLabel, verifiedLabel, verifiedTone, provisioningLabel };
}

export function FederationIdentityCard({
  activeProfile,
  federatedResult,
  fallbackTenantId,
}: {
  activeProfile: NonNullable<FederatedCallbackResult['userProfile']>;
  federatedResult: FederatedCallbackResult | null;
  fallbackTenantId: string;
}) {
  const meta = resolveCardMetadata(activeProfile, federatedResult, fallbackTenantId);

  return (
    <div
      className="m3-card m3-stack"
      data-testid="federated-identity-card"
      style={{ padding: '1rem', borderRadius: '16px', gap: '0.75rem' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
        <FederationAvatar picture={activeProfile.picture} displayName={meta.displayName} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: '1rem' }}>{meta.displayName}</div>
          <div className="m3-workspace-subtitle" style={{ margin: 0 }}>
            {activeProfile.email}
          </div>
        </div>
      </div>

      <div className="m3-chip-row">
        <M3Chip label={meta.providerLabel} tone="primary" />
        <M3Chip label={meta.verifiedLabel} tone={meta.verifiedTone} />
        <M3Chip label={`Tenant: ${meta.resolvedTenant}`} tone="neutral" />
        {meta.provisioningLabel && <M3Chip label={meta.provisioningLabel} tone="success" />}
      </div>
    </div>
  );
}
