import {
  FederatedCallbackResult,
  FederationStatusPayload,
  ProviderStatusEntry,
} from '../../../data/auth_portal.api';
import { AuthSession } from '../../../../identity/domain/types';

export const DEFAULT_DEV_REDIRECT_URI = 'https://portal.angelpixel.io/callback';

export function buildLiveRedirectUri(selectedProvider: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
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

export function defaultDevCodeForProvider(isLive: boolean, selectedProvider: string): string {
  if (isLive) return '';
  return selectedProvider === 'google' ? 'dev_google_jit_2026' : 'dev_microsoft_jit_2026';
}

export function resolveEffectiveRedirectUri(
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
