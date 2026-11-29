import {
  FederatedCallbackResult,
  FederationStatusPayload,
  ProviderStatusEntry,
} from '../../../data/auth_portal.api';
import { AuthSession } from '../../../../identity/domain/types';
import { requireWebEnv } from '../../../../../shared/config/web_runtime.config';

export function requireDevRedirectUri(override?: string): string {
  return requireWebEnv('VITE_FEDERATION_DEV_REDIRECT_URI', override);
}

export function buildLiveRedirectUri(selectedProvider: string, originOverride?: string): string {
  const origin =
    originOverride ?? (typeof window !== 'undefined' ? window.location?.origin : undefined);
  if (!origin) {
    throw new Error('Cannot resolve live federation redirect URI without window.location.origin');
  }
  return `${origin}/api/v1/auth/federation/${selectedProvider}/callback`;
}

function resolvePayloadTenant(payload: FederatedCallbackResult, fallbackTenantId: string): string {
  return payload.user?.tenantId ?? payload.tenantId ?? payload.statePayload?.tenantId ?? fallbackTenantId;
}

function resolvePayloadProvider(payload: FederatedCallbackResult, fallbackProvider: string): string {
  return payload.userProfile?.provider ?? payload.statePayload?.provider ?? fallbackProvider;
}

function resolveRequiredSessionFields(payload: FederatedCallbackResult) {
  const tokens = payload.tokens ?? {};
  const user = payload.user ?? {};
  return {
    token: tokens.access_token ?? payload.accessToken,
    userId: user.id ?? payload.userId,
    email: user.email ?? payload.email,
    roles: user.roles ?? payload.roles,
  };
}

export function extractFederatedSession(
  payload: FederatedCallbackResult,
  fallbackTenantId: string,
  fallbackProvider: string
): AuthSession | null {
  const { token, userId, email, roles } = resolveRequiredSessionFields(payload);
  if (!token || !userId || !email) return null;

  const userProfile = payload.userProfile ?? {};
  return {
    token,
    userId,
    email,
    tenantId: resolvePayloadTenant(payload, fallbackTenantId),
    roles,
    name: userProfile.name,
    picture: userProfile.picture,
    provider: resolvePayloadProvider(payload, fallbackProvider),
  };
}

export function defaultDevCodeForProvider(
  isLive: boolean,
  selectedProvider: string,
  override?: string
): string {
  if (isLive) return '';
  const envKey =
    selectedProvider === 'google'
      ? 'VITE_FEDERATION_DEV_CODE_GOOGLE'
      : 'VITE_FEDERATION_DEV_CODE_MICROSOFT';
  return requireWebEnv(envKey, override);
}

export function resolveEffectiveRedirectUri(
  isLive: boolean,
  currentRedirectUri: string,
  selectedProvider: string
): string {
  const shouldSwitchToLive =
    isLive && !currentRedirectUri.includes('/api/v1/auth/federation/');
  return shouldSwitchToLive ? buildLiveRedirectUri(selectedProvider) : currentRedirectUri;
}

export function readStoredFederationResult(): FederatedCallbackResult | null {
  try {
    const stored = window.sessionStorage.getItem('identity_federation_last_result');
    if (!stored) return null;
    window.sessionStorage.removeItem('identity_federation_last_result');
    return JSON.parse(stored) as FederatedCallbackResult;
  } catch {
    return null;
  }
}

export function isLiveProviderConfigured(
  providerStatus: FederationStatusPayload | null,
  selectedProvider: string
): boolean {
  const statusMap = providerStatus?.providers as Record<string, ProviderStatusEntry> | undefined;
  return Boolean(statusMap?.[selectedProvider]?.configured);
}

export function resolveFederationViewFlags(
  providerStatus: FederationStatusPayload | null,
  provider: string,
  authorizationUrl: string | null
) {
  const providers = providerStatus?.providers;
  const allLiveConfigured = Boolean(providers?.google.configured && providers?.microsoft.configured);
  const showLiveBanner = Boolean(authorizationUrl && isLiveProviderConfigured(providerStatus, provider));
  const providerDisplayName = provider === 'google' ? 'Google' : 'Microsoft Entra ID';
  return { allLiveConfigured, showLiveBanner, providerDisplayName };
}
