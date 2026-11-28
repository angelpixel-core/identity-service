import { apiRequest, apiStreamRequest } from '../../../shared/api_client';
import { AuthSession } from '../../identity/domain/types';

export interface PlatformPosturePayload {
  readonly status: string;
  readonly governance: {
    readonly rootTenantId: string;
    readonly adr: string;
    readonly mode: string;
    readonly actor: {
      readonly userId: string | null;
      readonly tenantId: string | null;
      readonly roles: readonly string[];
    };
  };
  readonly infrastructurePosture: {
    readonly cloudIac: { readonly story: string; readonly provider: string; readonly tlsEndpoint: string; readonly status: string };
    readonly ingressTls: { readonly story: string; readonly protocol: string; readonly proxyMode: string; readonly status: string };
    readonly helmChart: { readonly story: string; readonly release: string; readonly schemaValidation: string; readonly networkPolicyZeroTrust: boolean };
    readonly cicdGuardrails: { readonly story: string; readonly nonRootUid: number; readonly imageTagPolicy: string; readonly rollbackCircuitBreaker: boolean };
    readonly networkPolicy: { readonly story: string; readonly defaultDenyAll: boolean; readonly allowedIngressPort: number; readonly status: string };
  };
  readonly securityPosture: {
    readonly rateLimiting: { readonly enabled: boolean; readonly windowMs: number; readonly maxRequestsPerWindow: number };
    readonly securityHeaders: { readonly helmetEnabled: boolean; readonly corsStrict: boolean; readonly hstsEnabled: boolean };
    readonly databaseTls: { readonly story: string; readonly mode: string; readonly activeGeneration: number; readonly sslEnabled: boolean; readonly minVersion: string; readonly rejectUnauthorized: boolean };
  };
  readonly vaultMetadata: {
    readonly story: string;
    readonly activeKeyId: string;
    readonly jwksKeysCount: number;
    readonly exposedKids: readonly string[];
    readonly jwksEndpoint: string;
  };
  readonly auditSummary: {
    readonly story: string;
    readonly source: string;
    readonly recentEventsCount: number;
    readonly bufferCapacity: number;
    readonly cloudWormRetentionDays: number;
  };
  readonly observability: {
    readonly w3cTraceContext: { readonly propagatedTraceparent: string | null; readonly requestId: string | null };
    readonly endpoints: { readonly metrics: string; readonly liveness: string; readonly readiness: string };
    readonly uptimeSeconds: number;
  };
  readonly timestamp: string;
}

export interface SecretsStatusPayload {
  readonly status: string;
  readonly signingKeys: {
    readonly activeKeyId: string;
    readonly retainedKeysCount: number;
    readonly jwksKeysCount: number;
    readonly exposedKids: readonly string[];
    readonly jwksEndpoint: string;
  };
  readonly databasePool: {
    readonly mode: string;
    readonly activeGeneration: number;
    readonly ssl?: { readonly enabled: boolean; readonly minVersion: string; readonly rejectUnauthorized: boolean };
  };
  readonly timestamp: string;
}

export interface ClientTenantBindingItem {
  readonly id: string;
  readonly clientId: string;
  readonly tenantId: string;
  readonly customDomain: string | null;
  readonly allowedRedirectUris: readonly string[];
  readonly allowedCorsOrigins: readonly string[];
  readonly isActive: boolean;
}

export interface ProbeSnapshot {
  readonly live: { readonly status: number; readonly body: unknown };
  readonly ready: { readonly status: number; readonly body: unknown };
  readonly metricsRaw: string;
  readonly traceparent: string | null;
}

export interface AuditEventRecord {
  readonly timestamp?: string;
  readonly eventType: string;
  readonly severity: string;
  readonly status: string;
  readonly tenantId?: string;
  readonly actorId?: string;
  readonly traceId?: string;
  readonly trace?: { readonly traceId?: string };
}

export interface AuditEventsPayload {
  readonly status: string;
  readonly count: number;
  readonly events: readonly AuditEventRecord[];
}

export interface AuditFilterQuery {
  readonly tenant?: string;
  readonly severity?: string;
  readonly eventType?: string;
  readonly traceId?: string;
}

type PlatformSession = Pick<AuthSession, 'token' | 'tenantId'>;
type ErrorBody = { readonly message?: string; readonly error?: string };

function extractPlatformError(data: ErrorBody | undefined, fallback: string): string {
  return data?.message ?? data?.error ?? fallback;
}

export async function fetchPlatformPosture(session: PlatformSession): Promise<{
  posture: PlatformPosturePayload;
  traceHeader: string | null;
}> {
  const res = await apiRequest<PlatformPosturePayload & ErrorBody>('/api/v1/platform/posture', {
    token: session.token,
    tenantId: session.tenantId,
    traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
  });
  const traceHeader = res.trace.traceparent ?? res.trace.requestId;
  if (!res.ok) {
    throw Object.assign(
      new Error(res.data?.error || `Error ${res.status} cargando postura de plataforma`),
      { traceHeader }
    );
  }
  return { posture: res.data, traceHeader };
}

export async function fetchVaultSecretsStatus(
  session: PlatformSession
): Promise<SecretsStatusPayload> {
  const res = await apiRequest<SecretsStatusPayload & ErrorBody>('/api/v1/secrets/status', {
    token: session.token,
    tenantId: session.tenantId,
  });
  if (!res.ok) {
    throw new Error(res.data?.error || `Error ${res.status} consultando estado de bóveda`);
  }
  return res.data;
}

export async function rotateVaultSigningKey(
  session: PlatformSession,
  keyId?: string
): Promise<{ activeKeyId?: string }> {
  const body = keyId && keyId.trim().length > 0 ? { keyId: keyId.trim() } : {};
  const res = await apiRequest<{ activeKeyId?: string } & ErrorBody>(
    '/api/v1/secrets/rotate-signing-key',
    { method: 'POST', token: session.token, tenantId: session.tenantId, body }
  );
  if (!res.ok) {
    throw new Error(res.data?.error || `Error ${res.status} rotando llave RSA`);
  }
  return res.data;
}

export async function listClientTenantBindings(
  session: PlatformSession,
  clientId: string
): Promise<readonly ClientTenantBindingItem[]> {
  const res = await apiRequest<{ bindings?: ClientTenantBindingItem[] } & ErrorBody>(
    `/api/v1/clients/${encodeURIComponent(clientId)}/bindings`,
    { token: session.token, tenantId: session.tenantId }
  );
  if (!res.ok) {
    throw new Error(extractPlatformError(res.data, 'No se pudieron cargar los bindings'));
  }
  return Array.isArray(res.data?.bindings) ? res.data.bindings : [];
}

export async function createClientTenantBinding(
  session: PlatformSession,
  clientId: string,
  input: {
    tenantId: string;
    customDomain: string | null;
    allowedRedirectUris: readonly string[];
    allowedCorsOrigins: readonly string[];
  }
): Promise<void> {
  const res = await apiRequest<ErrorBody>(
    `/api/v1/clients/${encodeURIComponent(clientId)}/bindings`,
    { method: 'POST', token: session.token, tenantId: session.tenantId, body: input }
  );
  if (!res.ok) {
    throw new Error(extractPlatformError(res.data, 'No se pudo crear el binding'));
  }
}

export async function toggleClientTenantBinding(
  session: PlatformSession,
  binding: Pick<ClientTenantBindingItem, 'clientId' | 'id' | 'isActive'>
): Promise<void> {
  const res = await apiRequest<ErrorBody>(
    `/api/v1/clients/${encodeURIComponent(binding.clientId)}/bindings/${encodeURIComponent(binding.id)}`,
    { method: 'PATCH', token: session.token, tenantId: session.tenantId, body: { isActive: !binding.isActive } }
  );
  if (!res.ok) {
    throw new Error(extractPlatformError(res.data, 'No se pudo actualizar el binding'));
  }
}

export async function revokeClientTenantBinding(
  session: PlatformSession,
  binding: Pick<ClientTenantBindingItem, 'clientId' | 'id'>
): Promise<void> {
  const res = await apiRequest<ErrorBody>(
    `/api/v1/clients/${encodeURIComponent(binding.clientId)}/bindings/${encodeURIComponent(binding.id)}`,
    { method: 'DELETE', token: session.token, tenantId: session.tenantId }
  );
  if (!res.ok) {
    throw new Error(extractPlatformError(res.data, 'No se pudo revocar el binding'));
  }
}

export async function fetchSreProbeSnapshot(sessionTraceparent: string): Promise<ProbeSnapshot> {
  const [liveRes, readyRes, metricsRes] = await Promise.all([
    apiRequest('/health/live', { traceparent: sessionTraceparent }),
    apiRequest('/health/ready', { traceparent: sessionTraceparent }),
    apiRequest<string>('/metrics', { traceparent: sessionTraceparent }),
  ]);
  return {
    live: { status: liveRes.status, body: liveRes.data },
    ready: { status: readyRes.status, body: readyRes.data },
    metricsRaw: typeof metricsRes.data === 'string' ? metricsRes.data : JSON.stringify(metricsRes.data),
    traceparent: liveRes.trace.traceparent ?? sessionTraceparent,
  };
}

export function buildAuditFilterParams(filters: AuditFilterQuery): URLSearchParams {
  const params = new URLSearchParams();
  const entries: ReadonlyArray<[string, string | undefined, boolean]> = [
    ['tenantId', filters.tenant, false],
    ['severity', filters.severity, true],
    ['eventType', filters.eventType, true],
    ['traceId', filters.traceId, false],
  ];
  for (const [key, raw, upper] of entries) {
    const trimmed = raw?.trim();
    if (trimmed) params.set(key, upper ? trimmed.toUpperCase() : trimmed);
  }
  return params;
}

export async function fetchAuditEvents(
  session: PlatformSession,
  filters: AuditFilterQuery
): Promise<readonly AuditEventRecord[]> {
  const params = buildAuditFilterParams(filters);
  params.set('limit', '50');
  const res = await apiRequest<AuditEventsPayload & ErrorBody>(
    `/api/v1/audit/events?${params.toString()}`,
    { token: session.token, tenantId: session.tenantId }
  );
  if (!res.ok) {
    throw new Error(extractPlatformError(res.data, `Error ${res.status} consultando auditoría`));
  }
  return Array.isArray(res.data.events) ? res.data.events : [];
}

function parseSseFrames(bufferChunk: string): { frames: string[]; rest: string } {
  const parts = bufferChunk.split('\n\n');
  const rest = parts.pop() ?? '';
  return { frames: parts, rest };
}

function tryParseAuditFrame(frame: string): AuditEventRecord | null {
  const dataLines = frame
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim());
  if (dataLines.length === 0) return null;
  try {
    return JSON.parse(dataLines.join('\n')) as AuditEventRecord;
  } catch {
    return null;
  }
}

export async function streamAuditEvents(params: {
  session: PlatformSession;
  filters: AuditFilterQuery;
  signal: AbortSignal;
  isCancelled: () => boolean;
  onEvent: (event: AuditEventRecord) => void;
}): Promise<void> {
  const query = buildAuditFilterParams(params.filters).toString();
  const url = query ? `/api/v1/audit/stream?${query}` : '/api/v1/audit/stream';
  const response = await apiStreamRequest(url, {
    token: params.session.token,
    tenantId: params.session.tenantId,
    signal: params.signal,
  });

  if (!response.ok || !response.body) {
    throw new Error(`Error ${response.status} conectando stream en vivo`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (!params.isCancelled()) {
    const { value, done } = await reader.read();
    if (done) break;
    const parsed = parseSseFrames(buffer + decoder.decode(value, { stream: true }));
    buffer = parsed.rest;
    for (const frame of parsed.frames) {
      const incoming = tryParseAuditFrame(frame);
      if (incoming) params.onEvent(incoming);
    }
  }
}
