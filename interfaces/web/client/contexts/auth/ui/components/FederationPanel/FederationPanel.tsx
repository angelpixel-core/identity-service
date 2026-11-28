import { useEffect, useState } from 'react';
import {
  M3AlertBanner,
  M3Button,
  M3Chip,
  M3JsonViewer,
  M3TextField,
} from '../../../../../design-system/components/M3Primitives';
import {
  FederatedCallbackResult,
  FederationStatusPayload,
  fetchFederationStatus,
  processFederatedCallback,
  ProviderStatusEntry,
  startFederatedLogin,
} from '../../../data/auth_portal_api';
import { AuthSession } from '../../../../identity/domain/types';

export interface DynamicFederatedProviderSummary {
  readonly id: string;
  readonly displayName: string;
  readonly protocol: 'oidc' | 'oauth2';
}

export interface FederationPanelProps {
  onFederatedSession: (session: AuthSession) => void;
  federatedProviders?: readonly DynamicFederatedProviderSummary[];
  defaultTenantId?: string;
}

const DEFAULT_DEV_REDIRECT_URI = 'https://portal.angelpixel.io/callback';

function buildLiveRedirectUri(selectedProvider: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  return `${origin}/api/v1/auth/federation/${selectedProvider}/callback`;
}

function extractFederatedSession(
  payload: FederatedCallbackResult,
  fallbackTenantId: string,
  fallbackProvider: string
): AuthSession | null {
  const token = payload.tokens?.access_token ?? payload.accessToken;
  const resolvedUserId = payload.user?.id ?? payload.userId;
  const resolvedEmail = payload.user?.email ?? payload.email;
  if (!token || !resolvedUserId || !resolvedEmail) return null;

  return {
    token,
    userId: resolvedUserId,
    email: resolvedEmail,
    tenantId:
      payload.user?.tenantId ?? payload.tenantId ?? payload.statePayload?.tenantId ?? fallbackTenantId,
    roles: payload.user?.roles ?? payload.roles,
    name: payload.userProfile?.name,
    picture: payload.userProfile?.picture,
    provider: payload.userProfile?.provider ?? payload.statePayload?.provider ?? fallbackProvider,
  };
}

function defaultDevCodeForProvider(isLive: boolean, selectedProvider: string): string {
  if (isLive) return '';
  return selectedProvider === 'google' ? 'dev_google_jit_2026' : 'dev_microsoft_jit_2026';
}

function resolveEffectiveRedirectUri(
  isLive: boolean,
  currentRedirectUri: string,
  selectedProvider: string
): string {
  const shouldSwitchToLive =
    isLive &&
    (currentRedirectUri === DEFAULT_DEV_REDIRECT_URI ||
      currentRedirectUri.includes('/api/v1/auth/federation/'));
  return shouldSwitchToLive ? buildLiveRedirectUri(selectedProvider) : currentRedirectUri;
}

function readStoredFederationResult(): FederatedCallbackResult | null {
  try {
    const stored = window.sessionStorage.getItem('identity_federation_last_result');
    if (!stored) return null;
    window.sessionStorage.removeItem('identity_federation_last_result');
    return JSON.parse(stored) as FederatedCallbackResult;
  } catch {
    return null;
  }
}

/**
 * Federación de Identidad Externa (Google, Microsoft Entra ID & IdPs por Tenant - US-10, US-11, US-34).
 */
export function FederationPanel({
  onFederatedSession,
  federatedProviders,
  defaultTenantId = 'acme-corp',
}: FederationPanelProps) {
  const [provider, setProvider] = useState<string>('google');
  const [tenantId, setTenantId] = useState(defaultTenantId);
  const [redirectUri, setRedirectUri] = useState(DEFAULT_DEV_REDIRECT_URI);
  const [authCode, setAuthCode] = useState('dev_google_jit_2026');
  const [stateToken, setStateToken] = useState('');
  const [authorizationUrl, setAuthorizationUrl] = useState<string | null>(null);
  const [result, setResult] = useState<unknown>(null);
  const [traceparent, setTraceparent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [providerStatus, setProviderStatus] = useState<FederationStatusPayload | null>(null);
  const [showUseCaseInfo, setShowUseCaseInfo] = useState(false);

  const applyFederatedPayload = (payload: FederatedCallbackResult) => {
    setResult(payload);
    setError(null);
    const federatedSession = extractFederatedSession(payload, tenantId, provider);
    if (federatedSession) {
      onFederatedSession(federatedSession);
    }
  };

  useEffect(() => {
    let active = true;
    void fetchFederationStatus().then((status) => {
      if (!active || !status) return;
      setProviderStatus(status);
      if (status.providers.google.configured) {
        setRedirectUri(buildLiveRedirectUri('google'));
        setAuthCode('');
      }
    });

    const storedPayload = readStoredFederationResult();
    if (storedPayload) {
      applyFederatedPayload(storedPayload);
    }

    const handleMessage = (event: MessageEvent) => {
      if (
        event.origin === window.location.origin &&
        event.data?.type === 'identity-service:federation-callback' &&
        event.data?.payload
      ) {
        applyFederatedPayload(event.data.payload as FederatedCallbackResult);
      }
    };
    window.addEventListener('message', handleMessage);

    return () => {
      active = false;
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  const handleStartLogin = async (selectedProvider: string) => {
    setProvider(selectedProvider);
    setBusy(true);
    setError(null);
    setAuthorizationUrl(null);
    try {
      const statusMap = providerStatus?.providers as Record<string, ProviderStatusEntry> | undefined;
      const isLive = Boolean(statusMap?.[selectedProvider]?.configured);
      const effectiveRedirectUri = resolveEffectiveRedirectUri(isLive, redirectUri, selectedProvider);
      if (effectiveRedirectUri !== redirectUri) {
        setRedirectUri(effectiveRedirectUri);
      }

      const loginRes = await startFederatedLogin({
        provider: selectedProvider,
        tenantId,
        redirectUri: effectiveRedirectUri,
      });

      setTraceparent(loginRes.traceparent);
      setResult(loginRes.data);
      if (!loginRes.ok) {
        setError(loginRes.error);
        return;
      }

      setAuthorizationUrl(loginRes.authorizationUrl);
      if (loginRes.state) {
        setStateToken(loginRes.state);
      }
      setAuthCode(defaultDevCodeForProvider(isLive, selectedProvider));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenLiveLogin = () => {
    if (!authorizationUrl) return;
    const popup = window.open(authorizationUrl, 'oidc-federation-login', 'width=540,height=680');
    if (!popup) {
      window.location.assign(authorizationUrl);
    }
  };

  const handleProcessCallback = async () => {
    setBusy(true);
    setError(null);
    try {
      const callbackRes = await processFederatedCallback({
        provider,
        code: authCode,
        state: stateToken,
      });

      setTraceparent(callbackRes.traceparent);
      if (!callbackRes.ok) {
        setResult(callbackRes.data);
        setError(callbackRes.error);
        return;
      }
      if (callbackRes.data) {
        applyFederatedPayload(callbackRes.data);
      }
    } finally {
      setBusy(false);
    }
  };

  const federatedResult =
    result && typeof result === 'object' ? (result as FederatedCallbackResult) : null;
  const activeProfile = federatedResult?.userProfile;
  const allLiveConfigured = Boolean(
    providerStatus?.providers.google.configured && providerStatus?.providers.microsoft.configured
  );

  return (
    <div className="m3-stack">
      <div>
        <div className="m3-title-with-info">
          <h2 className="m3-section-title" style={{ marginBottom: 0 }}>
            Federación Social &amp; JIT Provisioning
          </h2>
          <button
            type="button"
            className="m3-info-btn"
            aria-label="Información de casos de uso"
            aria-expanded={showUseCaseInfo}
            title={'US-10: Login OIDC Externo\nUS-11: Account Linking & JIT Provisioning'}
            onClick={() => setShowUseCaseInfo((prev) => !prev)}
          >
            i
          </button>
        </div>
        <p className="m3-workspace-subtitle">
          Inicia sesión con proveedores externos OIDC y vincula identidades en el inquilino.
        </p>
        {showUseCaseInfo && (
          <div className="m3-info-popover" role="note">
            <strong>US-10:</strong> Inicio de sesión OIDC externo (Google / Microsoft) y validación
            Anti-CSRF (<code>state</code> / <code>nonce</code>).
            <br />
            <strong>US-11:</strong> Vinculación automática de cuentas (Account Linking) y
            aprovisionamiento Just-In-Time (JIT).
          </div>
        )}
      </div>

      {providerStatus && (
        <div className="m3-stack" data-testid="federation-provider-status">
          <div className="m3-status-table" role="table" aria-label="Estado de proveedores OIDC">
            <div className="m3-status-row" role="row">
              <span className="m3-status-label" role="cell">
                Google OIDC
              </span>
              <span
                className={`m3-status-dot ${providerStatus.providers.google.configured ? 'm3-status-dot--live' : 'm3-status-dot--offline'}`}
                role="cell"
                data-testid="federation-status-google"
                title={
                  providerStatus.providers.google.configured
                    ? 'Configurado (Live)'
                    : 'Emulador Dev (sin GOOGLE_CLIENT_ID)'
                }
                aria-label={
                  providerStatus.providers.google.configured
                    ? 'Google OIDC: Configurado (Live)'
                    : 'Google OIDC: Emulador Dev (sin GOOGLE_CLIENT_ID)'
                }
              />
            </div>
            <div className="m3-status-row" role="row">
              <span className="m3-status-label" role="cell">
                Microsoft Entra ID
              </span>
              <span
                className={`m3-status-dot ${providerStatus.providers.microsoft.configured ? 'm3-status-dot--live' : 'm3-status-dot--offline'}`}
                role="cell"
                data-testid="federation-status-microsoft"
                title={
                  providerStatus.providers.microsoft.configured
                    ? 'Configurado (Live)'
                    : 'Emulador Dev (sin MICROSOFT_CLIENT_ID)'
                }
                aria-label={
                  providerStatus.providers.microsoft.configured
                    ? 'Microsoft Entra ID: Configurado (Live)'
                    : 'Microsoft Entra ID: Emulador Dev (sin MICROSOFT_CLIENT_ID)'
                }
              />
            </div>
          </div>
          {(!providerStatus.providers.google.configured ||
            !providerStatus.providers.microsoft.configured) && (
            <M3AlertBanner
              severity="info"
              title="Modo Emulador Dev Local"
              message="No hay credenciales OIDC reales configuradas en .env; el backend usa el emulador local con códigos dev_google_jit_2026 / dev_microsoft_jit_2026."
            />
          )}
        </div>
      )}

      <M3TextField
        id="fed-tenant-id"
        label="Tenant ID"
        value={tenantId}
        onChange={(e) => setTenantId(e.target.value)}
      />

      <div className="m3-actions-row">
        {federatedProviders && federatedProviders.length > 0 ? (
          federatedProviders.map((item) => (
            <M3Button
              key={item.id}
              variant="outlined"
              onClick={() => handleStartLogin(item.id)}
              disabled={busy}
              data-testid={`fed-login-${item.id}`}
            >
              Continuar con {item.displayName}
            </M3Button>
          ))
        ) : (
          <>
            <M3Button variant="outlined" onClick={() => handleStartLogin('google')} disabled={busy}>
              Continuar con Google
            </M3Button>
            <M3Button variant="outlined" onClick={() => handleStartLogin('microsoft')} disabled={busy}>
              Continuar con Microsoft Entra ID
            </M3Button>
          </>
        )}
      </div>

      {authorizationUrl &&
        (providerStatus?.providers as Record<string, ProviderStatusEntry> | undefined)?.[provider]
          ?.configured && (
        <div className="m3-stack" style={{ gap: '0.5rem' }}>
          <M3AlertBanner
            severity="info"
            title={`Autorización OIDC Live (${provider === 'google' ? 'Google' : 'Microsoft Entra ID'})`}
            message={`Abre la URL oficial del proveedor para autenticarte y recibir el código real en ${redirectUri}.`}
          />
          <div className="m3-actions-row">
            <M3Button
              variant="tonal"
              onClick={handleOpenLiveLogin}
              disabled={busy}
              data-testid="federation-live-auth-link"
            >
              Abrir Login en {provider === 'google' ? 'Google' : 'Microsoft Entra ID'}
            </M3Button>
          </div>
        </div>
      )}

      <details className="m3-lab-details" open={!allLiveConfigured}>
        <summary>Laboratorio OIDC / Callback Manual</summary>
        <div className="m3-stack" style={{ marginTop: '0.75rem' }}>
          <M3TextField
            id="fed-redirect-uri"
            label="Redirect URI"
            value={redirectUri}
            onChange={(e) => setRedirectUri(e.target.value)}
          />
          <div className="m3-grid-2">
            <M3TextField
              id="fed-code"
              label="Authorization Code"
              value={authCode}
              onChange={(e) => setAuthCode(e.target.value)}
            />
            <M3TextField
              id="fed-state"
              label="Anti-CSRF State"
              value={stateToken}
              onChange={(e) => setStateToken(e.target.value)}
            />
          </div>
          <div>
            <M3Button
              variant="filled"
              onClick={handleProcessCallback}
              disabled={busy || !stateToken}
            >
              Procesar Callback JIT ({provider})
            </M3Button>
          </div>
        </div>
      </details>

      {error && <M3AlertBanner severity="error" title="Error de Federación" message={error} />}

      {activeProfile && (
        <div
          className="m3-card m3-stack"
          data-testid="federated-identity-card"
          style={{ padding: '1rem', borderRadius: '16px', gap: '0.75rem' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
            {activeProfile.picture ? (
              <img
                src={activeProfile.picture}
                alt={activeProfile.name || activeProfile.email || 'Federated avatar'}
                referrerPolicy="no-referrer"
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '999px',
                  objectFit: 'cover',
                }}
              />
            ) : (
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
                {(activeProfile.name || activeProfile.email || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: '1rem' }}>
                {activeProfile.name || activeProfile.email}
              </div>
              <div className="m3-workspace-subtitle" style={{ margin: 0 }}>
                {activeProfile.email}
              </div>
            </div>
          </div>

          <div className="m3-chip-row">
            <M3Chip
              label={
                activeProfile.provider === 'microsoft' ? 'Microsoft Entra ID' : 'Google OIDC'
              }
              tone="primary"
            />
            <M3Chip
              label={activeProfile.emailVerified ? 'Correo Verificado' : 'Correo No Verificado'}
              tone={activeProfile.emailVerified ? 'success' : 'warning'}
            />
            <M3Chip
              label={`Tenant: ${
                federatedResult?.user?.tenantId ??
                federatedResult?.statePayload?.tenantId ??
                tenantId
              }`}
              tone="neutral"
            />
            {typeof federatedResult?.isNewUser === 'boolean' && (
              <M3Chip
                label={
                  federatedResult.isNewUser
                    ? 'Aprovisionamiento JIT (Nuevo Usuario)'
                    : federatedResult.linked
                      ? 'Account Linking (Vinculado)'
                      : 'Identidad Federada Existente'
                }
                tone="success"
              />
            )}
          </div>
        </div>
      )}

      {result !== null && (
        <M3JsonViewer
          title="Respuesta Federación OIDC"
          badge={traceparent ?? provider}
          data={result}
          testId="federation-output-viewer"
        />
      )}
    </div>
  );
}
