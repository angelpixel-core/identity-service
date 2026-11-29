import { apiRequest, ApiRequestOptions } from '../../../shared/api.client';
import { AuthSession } from '../../identity/domain/types';

export interface SafeOAuthClient {
  readonly id: string;
  readonly tenantId?: string;
  readonly clientId: string;
  readonly clientName: string;
  readonly clientType: string;
  readonly clientProfile?: string;
  readonly status?: 'active' | 'suspended';
  readonly allowedOrigins: readonly string[];
  readonly redirectUris: readonly string[];
  readonly allowedGrantTypes: readonly string[];
  readonly scopes: readonly string[];
  readonly isActive: boolean;
  readonly secretGraceExpiresAt?: string | null;
}

export interface ClientBindingPreview {
  readonly id: string;
  readonly tenantId: string;
  readonly customDomain: string | null;
  readonly isActive: boolean;
}

export interface SafeTenantFederatedProviderItem {
  readonly id: string;
  readonly tenantId: string;
  readonly providerKey: string;
  readonly displayName: string;
  readonly protocol: 'oidc' | 'oauth2';
  readonly issuerUrl: string;
  readonly clientId: string;
  readonly hasClientSecret: boolean;
  readonly scopes: readonly string[];
  readonly enabled: boolean;
}

export type KycMinLevel = 'basic' | 'biometric_liveness';

export interface TenantPolicyDTO {
  readonly tenantId: string;
  readonly requiredAttributes: { readonly phone: boolean };
  readonly kycPolicy: { readonly required: boolean; readonly minLevel: KycMinLevel };
  readonly allowedAuthMethods: {
    readonly password: boolean;
    readonly passkeys: boolean;
    readonly federatedOidc: boolean;
  };
  readonly updatedAt: string;
  readonly updatedBy: string;
  readonly isDefault: boolean;
}

export interface AuthConfigInspectionResult {
  readonly status: number;
  readonly etag: string | null;
  readonly cacheControl: string | null;
  readonly payload: Record<string, unknown>;
}

type TenantSession = Pick<AuthSession, 'token' | 'tenantId' | 'userId'>;
type ErrorPayload = { readonly error_description?: string; readonly message?: string; readonly error?: string };

function extractTenantApiError(data: ErrorPayload | undefined, fallback: string): string {
  return String(data?.error_description ?? data?.message ?? data?.error ?? fallback);
}

async function requestTenantApi<T extends ErrorPayload>(
  path: string,
  options: ApiRequestOptions,
  fallbackError: string
): Promise<T> {
  const res = await apiRequest<T>(path, options);
  if (!res.ok) {
    throw new Error(extractTenantApiError(res.data, fallbackError));
  }
  return res.data;
}

export async function listTenantOAuthClients(
  session: Pick<TenantSession, 'token' | 'tenantId'>
): Promise<readonly SafeOAuthClient[]> {
  const data = await requestTenantApi<{ clients?: SafeOAuthClient[] } & ErrorPayload>(
    '/api/v1/oauth2/clients',
    { token: session.token, tenantId: session.tenantId },
    'No se pudieron cargar los clientes OAuth2'
  );
  return Array.isArray(data?.clients) ? data.clients : [];
}

export interface ClientSecretMutationResult {
  readonly clientId?: string;
  readonly clientSecret?: string;
  readonly secretGraceExpiresAt?: string | null;
}

export async function registerTenantOAuthClient(
  session: Pick<TenantSession, 'token' | 'tenantId'>,
  input: {
    clientName: string;
    clientProfile: 'spa' | 'web' | 'native' | 'm2m';
    allowedOrigins: readonly string[];
    redirectUris: readonly string[];
    scopes: readonly string[];
  }
): Promise<ClientSecretMutationResult> {
  return requestTenantApi<ClientSecretMutationResult & ErrorPayload>(
    '/api/v1/clients',
    { method: 'POST', token: session.token, tenantId: session.tenantId, body: input },
    'No se pudo registrar el cliente'
  );
}

export async function updateTenantOAuthClientStatus(
  session: Pick<TenantSession, 'token' | 'tenantId'>,
  clientId: string,
  status: 'active' | 'suspended'
): Promise<void> {
  await requestTenantApi<ErrorPayload>(
    `/api/v1/clients/${encodeURIComponent(clientId)}`,
    { method: 'PATCH', token: session.token, tenantId: session.tenantId, body: { status } },
    'No se pudo actualizar el estado'
  );
}

export async function rotateTenantOAuthClientSecret(
  session: Pick<TenantSession, 'token' | 'tenantId'>,
  clientId: string,
  gracePeriodSeconds: number = 300
): Promise<ClientSecretMutationResult> {
  return requestTenantApi<ClientSecretMutationResult & ErrorPayload>(
    `/api/v1/clients/${encodeURIComponent(clientId)}/rotate-secret`,
    {
      method: 'POST',
      token: session.token,
      tenantId: session.tenantId,
      body: { gracePeriodSeconds },
    },
    'No se pudo rotar el secreto'
  );
}

export async function listClientBindingsPreview(
  session: Pick<TenantSession, 'token' | 'tenantId'>,
  clientId: string
): Promise<readonly ClientBindingPreview[] | null> {
  const res = await apiRequest<{ bindings?: readonly ClientBindingPreview[] }>(
    `/api/v1/clients/${encodeURIComponent(clientId)}/bindings`,
    { token: session.token, tenantId: session.tenantId }
  );
  if (!res.ok) return null;
  return Array.isArray(res.data?.bindings) ? res.data.bindings : [];
}

export async function validateClientOriginProbe(params: {
  clientId: string;
  origin: string;
}): Promise<{ traceparent: string | null; payload: Record<string, unknown> }> {
  const res = await apiRequest('/api/v1/oauth2/clients/validate', {
    method: 'POST',
    body: params,
  });
  return {
    traceparent: res.trace.traceparent,
    payload: { status: res.status, ...((res.data as object) || {}) },
  };
}

export async function requestM2mClientCredentialsToken(params: {
  clientId: string;
  clientSecret: string;
  scope: string;
}): Promise<{
  ok: boolean;
  traceparent: string | null;
  data: unknown;
  error: string | null;
}> {
  const res = await apiRequest<ErrorPayload>('/api/v1/oauth2/token', {
    method: 'POST',
    body: {
      grant_type: 'client_credentials',
      client_id: params.clientId,
      client_secret: params.clientSecret,
      scope: params.scope,
    },
  });
  return {
    ok: res.ok,
    traceparent: res.trace.traceparent,
    data: res.data,
    error: res.ok ? null : extractTenantApiError(res.data, 'Error emitiendo token M2M'),
  };
}

export async function probeTenantUserReadAccess(
  session: Pick<TenantSession, 'token' | 'userId'>,
  targetTenantId: string
): Promise<{ status: number; traceparent: string | null; payload: unknown }> {
  const res = await apiRequest(`/api/v1/users/${encodeURIComponent(session.userId)}`, {
    token: session.token,
    tenantId: targetTenantId,
  });
  return {
    status: res.status,
    traceparent: res.trace.traceparent,
    payload: { httpStatus: res.status, requestedTenant: targetTenantId, body: res.data },
  };
}

export async function listTenantFederatedProviders(
  session: Pick<TenantSession, 'token' | 'tenantId'>,
  targetTenantId: string
): Promise<readonly SafeTenantFederatedProviderItem[]> {
  const res = await apiRequest<{ providers?: readonly SafeTenantFederatedProviderItem[] } & ErrorPayload>(
    `/api/v1/tenants/${encodeURIComponent(targetTenantId)}/federation/providers`,
    { token: session.token, tenantId: session.tenantId }
  );
  if (!res.ok) {
    throw new Error(extractTenantApiError(res.data, `HTTP ${res.status}`));
  }
  return Array.isArray(res.data?.providers) ? res.data.providers : [];
}

export async function registerTenantFederatedProvider(
  session: Pick<TenantSession, 'token' | 'tenantId'>,
  targetTenantId: string,
  input: {
    providerKey: string;
    displayName: string;
    protocol: 'oidc' | 'oauth2';
    issuerUrl: string;
    clientId: string;
    clientSecret?: string;
    scopes: readonly string[];
  }
): Promise<SafeTenantFederatedProviderItem> {
  const res = await apiRequest<SafeTenantFederatedProviderItem & ErrorPayload>(
    `/api/v1/tenants/${encodeURIComponent(targetTenantId)}/federation/providers`,
    { method: 'POST', token: session.token, tenantId: session.tenantId, body: input }
  );
  if (!res.ok) {
    throw new Error(extractTenantApiError(res.data, `HTTP ${res.status}`));
  }
  return res.data;
}

export async function deleteTenantFederatedProvider(
  session: Pick<TenantSession, 'token' | 'tenantId'>,
  targetTenantId: string,
  providerKey: string
): Promise<void> {
  const res = await apiRequest<ErrorPayload>(
    `/api/v1/tenants/${encodeURIComponent(targetTenantId)}/federation/providers/${encodeURIComponent(providerKey)}`,
    { method: 'DELETE', token: session.token, tenantId: session.tenantId }
  );
  if (!res.ok) {
    throw new Error(extractTenantApiError(res.data, `HTTP ${res.status}`));
  }
}

export async function fetchTenantPolicy(
  session: Pick<TenantSession, 'token' | 'tenantId'>,
  targetTenantId: string
): Promise<TenantPolicyDTO> {
  return requestTenantApi<TenantPolicyDTO & ErrorPayload>(
    `/api/v1/tenants/${encodeURIComponent(targetTenantId)}/policy`,
    { token: session.token, tenantId: session.tenantId },
    'No se pudo cargar la política'
  );
}

export async function saveTenantPolicy(
  session: Pick<TenantSession, 'token' | 'tenantId'>,
  targetTenantId: string,
  body: {
    requiredAttributes: { phone: boolean };
    kycPolicy: { required: boolean; minLevel: KycMinLevel };
    allowedAuthMethods: { password: boolean; passkeys: boolean; federatedOidc: boolean };
  }
): Promise<TenantPolicyDTO> {
  return requestTenantApi<TenantPolicyDTO & ErrorPayload>(
    `/api/v1/tenants/${encodeURIComponent(targetTenantId)}/policy`,
    { method: 'PUT', token: session.token, tenantId: session.tenantId, body },
    'No se pudo guardar la política'
  );
}

export async function inspectPublicAuthConfig(params: {
  clientId: string;
  tenantId: string;
}): Promise<AuthConfigInspectionResult> {
  const qs = new URLSearchParams({
    client_id: params.clientId.trim() || 'portal-web',
    tenant_id: params.tenantId,
  });
  const res = await apiRequest<Record<string, unknown> & ErrorPayload>(
    `/api/v1/auth/config?${qs.toString()}`
  );
  if (!res.ok) {
    throw new Error(extractTenantApiError(res.data, `HTTP ${res.status}`));
  }
  return {
    status: res.status,
    etag: res.headers?.etag ?? null,
    cacheControl: res.headers?.cacheControl ?? null,
    payload: res.data,
  };
}
