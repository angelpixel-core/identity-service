import { useEffect, useState } from 'react';
import { M3TextField } from '../../../../../design-system/components/M3Primitives';
import {
  FederatedCallbackResult,
  FederationStatusPayload,
  fetchFederationStatus,
  processFederatedCallback,
  startFederatedLogin,
} from '../../../data/auth_portal.api';
import { AuthSession } from '../../../../identity/domain/types';
import {
  buildLiveRedirectUri,
  defaultDevCodeForProvider,
  extractFederatedSession,
  isLiveProviderConfigured,
  readStoredFederationResult,
  requireDevRedirectUri,
  resolveEffectiveRedirectUri,
  resolveFederationViewFlags,
} from './federation_panel.helpers';
import {
  FederationLabSection,
  FederationProviderButtons,
  FederationStatusSection,
} from './FederationPanelSections';
import {
  FederationHeader,
  FederationLiveAuthBanner,
  FederationResultsSection,
} from './FederationPanelWidgets';

export interface DynamicFederatedProviderSummary {
  readonly id: string;
  readonly displayName: string;
  readonly protocol: 'oidc' | 'oauth2';
}

export interface FederationPanelProps {
  onFederatedSession: (session: AuthSession) => void;
  federatedProviders?: readonly DynamicFederatedProviderSummary[];
  defaultTenantId?: string;
  defaultRedirectUri?: string;
  defaultDevCodes?: Partial<Record<'google' | 'microsoft', string>>;
}

function useFederationEffects({
  setProviderStatus,
  setRedirectUri,
  setAuthCode,
  onPayload,
}: {
  setProviderStatus: (status: FederationStatusPayload) => void;
  setRedirectUri: (uri: string) => void;
  setAuthCode: (code: string) => void;
  onPayload: (payload: FederatedCallbackResult) => void;
}) {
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
    if (storedPayload) onPayload(storedPayload);

    const handleMessage = (event: MessageEvent) => {
      if (
        event.origin === window.location.origin &&
        event.data?.type === 'identity-service:federation-callback' &&
        event.data?.payload
      ) {
        onPayload(event.data.payload as FederatedCallbackResult);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      active = false;
      window.removeEventListener('message', handleMessage);
    };
  }, []);
}

/**
 * Federación de Identidad Externa (Google, Microsoft Entra ID & IdPs por Tenant - US-10, US-11, US-34).
 */
export function FederationPanel({
  onFederatedSession,
  federatedProviders,
  defaultTenantId = 'acme-corp',
  defaultRedirectUri,
  defaultDevCodes,
}: FederationPanelProps) {
  const [provider, setProvider] = useState<string>('google');
  const [tenantId, setTenantId] = useState(defaultTenantId);
  const [redirectUri, setRedirectUri] = useState(() => requireDevRedirectUri(defaultRedirectUri));
  const [authCode, setAuthCode] = useState(() =>
    defaultDevCodeForProvider(false, 'google', defaultDevCodes?.google)
  );
  const [stateToken, setStateToken] = useState('');
  const [authorizationUrl, setAuthorizationUrl] = useState<string | null>(null);
  const [result, setResult] = useState<unknown>(null);
  const [traceparent, setTraceparent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [providerStatus, setProviderStatus] = useState<FederationStatusPayload | null>(null);

  const applyFederatedPayload = (payload: FederatedCallbackResult) => {
    setResult(payload);
    setError(null);
    const federatedSession = extractFederatedSession(payload, tenantId, provider);
    if (federatedSession) onFederatedSession(federatedSession);
  };

  useFederationEffects({
    setProviderStatus,
    setRedirectUri,
    setAuthCode,
    onPayload: applyFederatedPayload,
  });

  const handleStartLogin = async (selectedProvider: string) => {
    setProvider(selectedProvider);
    setBusy(true);
    setError(null);
    setAuthorizationUrl(null);
    try {
      const isLive = isLiveProviderConfigured(providerStatus, selectedProvider);
      const effectiveRedirectUri = resolveEffectiveRedirectUri(isLive, redirectUri, selectedProvider);
      if (effectiveRedirectUri !== redirectUri) setRedirectUri(effectiveRedirectUri);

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
      if (loginRes.state) setStateToken(loginRes.state);
      const codeOverride =
        selectedProvider === 'google' ? defaultDevCodes?.google : defaultDevCodes?.microsoft;
      setAuthCode(defaultDevCodeForProvider(isLive, selectedProvider, codeOverride));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenLiveLogin = () => {
    if (!authorizationUrl) return;
    const popup = window.open(authorizationUrl, 'oidc-federation-login', 'width=540,height=680');
    if (!popup) window.location.assign(authorizationUrl);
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
      if (callbackRes.data) applyFederatedPayload(callbackRes.data);
    } finally {
      setBusy(false);
    }
  };

  const { allLiveConfigured, showLiveBanner, providerDisplayName } = resolveFederationViewFlags(
    providerStatus,
    provider,
    authorizationUrl
  );

  return (
    <div className="m3-stack">
      <FederationHeader />

      {providerStatus && <FederationStatusSection providerStatus={providerStatus} />}

      <M3TextField
        id="fed-tenant-id"
        label="Tenant ID"
        value={tenantId}
        onChange={(e) => setTenantId(e.target.value)}
      />

      <FederationProviderButtons
        federatedProviders={federatedProviders}
        busy={busy}
        onStartLogin={handleStartLogin}
      />

      {showLiveBanner && (
        <FederationLiveAuthBanner
          providerDisplayName={providerDisplayName}
          redirectUri={redirectUri}
          busy={busy}
          onOpenLiveLogin={handleOpenLiveLogin}
        />
      )}

      <FederationLabSection
        allLiveConfigured={allLiveConfigured}
        redirectUri={redirectUri}
        authCode={authCode}
        stateToken={stateToken}
        provider={provider}
        busy={busy}
        onRedirectUriChange={setRedirectUri}
        onAuthCodeChange={setAuthCode}
        onStateTokenChange={setStateToken}
        onProcessCallback={handleProcessCallback}
      />

      <FederationResultsSection
        error={error}
        result={result}
        tenantId={tenantId}
        provider={provider}
        traceparent={traceparent}
      />
    </div>
  );
}
