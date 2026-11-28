import { apiRequest } from '../../../shared/api_client';

export interface AuthConfigQuery {
  readonly clientId: string;
  readonly tenantId?: string;
  readonly domain?: string;
}

export interface DynamicAuthConfig {
  readonly tenantId: string;
  readonly clientId: string;
  readonly requiredFields: readonly ('email' | 'password' | 'phone')[];
  readonly allowedAuthMethods: {
    readonly password: boolean;
    readonly passkeys: boolean;
    readonly federatedOidc: boolean;
  };
  readonly kycRequired: boolean;
  readonly kycMinLevel: string;
  readonly federatedProviders?: readonly {
    readonly id: string;
    readonly displayName: string;
    readonly protocol: 'oidc' | 'oauth2';
  }[];
}

export interface OidcDiscoverySnapshot {
  readonly discovery: unknown;
  readonly jwks: unknown;
  readonly traceparent: string | null;
}

export interface ProviderStatusEntry {
  readonly configured: boolean;
  readonly mode: 'live' | 'dev_emulator';
  readonly envVar: string;
}

export interface FederationStatusPayload {
  readonly environment: string;
  readonly providers: {
    readonly google: ProviderStatusEntry;
    readonly microsoft: ProviderStatusEntry;
  };
}

export interface FederatedCallbackResult {
  readonly accessToken?: string;
  readonly userId?: string;
  readonly email?: string;
  readonly tenantId?: string;
  readonly roles?: string[];
  readonly isNewUser?: boolean;
  readonly linked?: boolean;
  readonly tokens?: { readonly access_token?: string };
  readonly user?: {
    readonly id?: string;
    readonly email?: string;
    readonly tenantId?: string;
    readonly roles?: string[];
  };
  readonly userProfile?: {
    readonly provider?: 'google' | 'microsoft';
    readonly externalSubjectId?: string;
    readonly email?: string;
    readonly emailVerified?: boolean;
    readonly name?: string;
    readonly picture?: string;
  };
  readonly statePayload?: {
    readonly tenantId?: string;
    readonly provider?: 'google' | 'microsoft';
  };
  readonly error?: string;
  readonly error_description?: string;
}

export interface FederatedLoginStartResult {
  readonly ok: boolean;
  readonly authorizationUrl: string | null;
  readonly state: string | null;
  readonly traceparent: string | null;
  readonly data: unknown;
  readonly error: string | null;
}

export interface FederatedCallbackProcessResult {
  readonly ok: boolean;
  readonly traceparent: string | null;
  readonly data: FederatedCallbackResult;
  readonly error: string | null;
}

export interface PkceApiResult<T = unknown> {
  readonly ok: boolean;
  readonly traceparent: string | null;
  readonly data: T;
  readonly error: string | null;
}

export interface PkceExchangeResult {
  readonly ok: boolean;
  readonly step: 'authorize' | 'token';
  readonly code?: string;
  readonly refreshToken?: string;
  readonly traceparent: string | null;
  readonly data: unknown;
  readonly error: string | null;
}

function isNonNullObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractStateFromUrl(targetUrl: string | null): string | null {
  if (!targetUrl) return null;
  try {
    return new URL(targetUrl).searchParams.get('state');
  } catch {
    return null;
  }
}

export async function fetchPublicAuthConfig(
  query: AuthConfigQuery
): Promise<DynamicAuthConfig | null> {
  const qs = new URLSearchParams({ client_id: query.clientId });
  if (query.tenantId) qs.set('tenant_id', query.tenantId);
  if (query.domain) qs.set('domain', query.domain);

  const res = await apiRequest<DynamicAuthConfig>(`/api/v1/auth/config?${qs.toString()}`);
  if (res.ok && res.data?.tenantId) {
    return res.data;
  }
  return null;
}

export async function fetchOidcDiscoverySnapshot(): Promise<OidcDiscoverySnapshot> {
  const [discRes, jwksRes] = await Promise.all([
    apiRequest('/.well-known/openid-configuration'),
    apiRequest('/.well-known/jwks.json'),
  ]);

  if (
    !discRes.ok ||
    !jwksRes.ok ||
    !isNonNullObject(discRes.data) ||
    !isNonNullObject(jwksRes.data)
  ) {
    throw new Error('No se pudo consultar el servidor OIDC.');
  }

  return {
    discovery: discRes.data,
    jwks: jwksRes.data,
    traceparent: discRes.trace.traceparent ?? jwksRes.trace.traceparent,
  };
}

export async function fetchFederationStatus(): Promise<FederationStatusPayload | null> {
  const res = await apiRequest<FederationStatusPayload>('/api/v1/auth/federation/status');
  if (res.ok && res.data?.providers) {
    return res.data;
  }
  return null;
}

function extractApiErrorMessage(
  data: { readonly error_description?: string; readonly message?: string; readonly error?: string } | undefined,
  fallback: string
): string {
  return data?.error_description ?? data?.message ?? data?.error ?? fallback;
}

async function postPkceCommand<T extends { readonly error?: string; readonly message?: string }>(
  path: string,
  body?: unknown,
  fallbackError?: string
): Promise<PkceApiResult<T>> {
  const res = await apiRequest<T>(path, { method: 'POST', body });
  return {
    ok: res.ok,
    traceparent: res.trace.traceparent,
    data: res.data,
    error: !res.ok && fallbackError ? extractApiErrorMessage(res.data, fallbackError) : null,
  };
}

export async function startFederatedLogin(params: {
  provider: string;
  tenantId: string;
  redirectUri: string;
}): Promise<FederatedLoginStartResult> {
  const query = new URLSearchParams({
    tenant_id: params.tenantId,
    redirect_uri: params.redirectUri,
    format: 'json',
  });

  const res = await apiRequest<{
    url?: string;
    authorizationUrl?: string;
    state?: string;
    error?: string;
    error_description?: string;
  }>(`/api/v1/auth/federation/${params.provider}/login?${query.toString()}`);

  if (!res.ok) {
    return {
      ok: false,
      authorizationUrl: null,
      state: null,
      traceparent: res.trace.traceparent,
      data: res.data,
      error: extractApiErrorMessage(res.data, `Error iniciando federación ${params.provider}`),
    };
  }

  const targetAuthUrl = res.data?.url ?? res.data?.authorizationUrl ?? null;
  return {
    ok: true,
    authorizationUrl: targetAuthUrl,
    state: res.data?.state ?? extractStateFromUrl(targetAuthUrl),
    traceparent: res.trace.traceparent,
    data: res.data,
    error: null,
  };
}

export async function processFederatedCallback(params: {
  provider: string;
  code: string;
  state: string;
}): Promise<FederatedCallbackProcessResult> {
  const res = await apiRequest<FederatedCallbackResult>(
    `/api/v1/auth/federation/${params.provider}/callback`,
    { method: 'POST', body: { code: params.code, state: params.state } }
  );

  return {
    ok: res.ok,
    traceparent: res.trace.traceparent,
    data: res.data,
    error: res.ok ? null : extractApiErrorMessage(res.data, 'Error procesando callback federado JIT'),
  };
}

export async function authorizePkceAndExchangeToken(params: {
  clientId: string;
  redirectUri: string;
  challenge: string;
  verifier: string;
}): Promise<PkceExchangeResult> {
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    code_challenge: params.challenge,
    code_challenge_method: 'S256',
  });

  const authRes = await apiRequest<{ code?: string; error?: string }>(
    `/oauth2/authorize?${query.toString()}`
  );
  if (!authRes.ok || !authRes.data?.code) {
    return {
      ok: false,
      step: 'authorize',
      traceparent: authRes.trace.traceparent,
      data: authRes.data,
      error: authRes.data?.error ?? 'Error en /oauth2/authorize',
    };
  }

  const code = authRes.data.code;
  const tokenRes = await postPkceCommand<{
    access_token?: string;
    refresh_token?: string;
    error?: string;
  }>(
    '/api/v1/oauth2/token',
    {
      grant_type: 'authorization_code',
      client_id: params.clientId,
      redirect_uri: params.redirectUri,
      code,
      code_verifier: params.verifier,
    },
    'Error en intercambio PKCE'
  );

  return {
    ok: tokenRes.ok,
    step: 'token',
    code,
    refreshToken: tokenRes.data?.refresh_token,
    traceparent: tokenRes.traceparent,
    data: tokenRes.data,
    error: tokenRes.error,
  };
}

export async function reseedDevRefreshSession(): Promise<
  PkceApiResult<{ refresh_token?: string; error?: string; message?: string }>
> {
  return postPkceCommand(
    '/api/v1/ops/reseed-dev-sessions',
    undefined,
    'Error inicializando sesión Refresh'
  );
}

export async function rotateRefreshToken(params: {
  refreshToken: string;
  clientId: string;
}): Promise<PkceApiResult<{ refresh_token?: string; error?: string }>> {
  return postPkceCommand(
    '/oauth2/refresh',
    { refresh_token: params.refreshToken, client_id: params.clientId },
    'Error rotando refresh token'
  );
}

export async function revokeRefreshSession(params: {
  token: string;
  clientId: string;
}): Promise<PkceApiResult> {
  return postPkceCommand('/oauth2/revoke', { token: params.token, client_id: params.clientId });
}
