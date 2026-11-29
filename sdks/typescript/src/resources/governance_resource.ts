import { AuthContextParams, HttpTransport, RequestOptions } from '../types/common';
import {
  AuditEventsResponse,
  ListAuditEventsParams,
  PlatformPosture,
  RotateDbCredentialsParams,
  RotateSigningKeyParams,
  RotationResult,
  SecretsStatus,
} from '../types/governance';
import { authRequestOptions, requireMethod, unwrap } from './request_helpers';

/** Gobernanza de plataforma, bóveda y auditoría. Requiere operador Root (`system` + `superadmin`). */
export class GovernanceResource {
  constructor(private readonly transport: HttpTransport) {}

  public async getSecretsStatus(params: AuthContextParams, options?: RequestOptions): Promise<SecretsStatus> {
    const get = requireMethod(this.transport, 'get');
    return unwrap(get<SecretsStatus>('/api/v1/secrets/status', authRequestOptions(params, options)));
  }

  public async rotateSigningKey(
    params: RotateSigningKeyParams,
    options?: RequestOptions
  ): Promise<RotationResult> {
    const { token, tenantId, ...fields } = params;
    return unwrap(
      this.transport.post<RotationResult>(
        '/api/v1/secrets/rotate-signing-key',
        fields,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async rotateDbCredentials(
    params: RotateDbCredentialsParams,
    options?: RequestOptions
  ): Promise<RotationResult> {
    const { token, tenantId, ...fields } = params;
    return unwrap(
      this.transport.post<RotationResult>(
        '/api/v1/secrets/rotate-db-credentials',
        fields,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async getPlatformPosture(params: AuthContextParams, options?: RequestOptions): Promise<PlatformPosture> {
    const get = requireMethod(this.transport, 'get');
    return unwrap(get<PlatformPosture>('/api/v1/platform/posture', authRequestOptions(params, options)));
  }

  public async listAuditEvents(
    params: ListAuditEventsParams,
    options?: RequestOptions
  ): Promise<AuditEventsResponse> {
    const get = requireMethod(this.transport, 'get');
    const { token, tenantId, severity, eventTenantId, eventType, traceId, limit } = params;
    const query = new URLSearchParams();
    if (severity) query.set('severity', severity);
    if (eventTenantId) query.set('tenantId', eventTenantId);
    if (eventType) query.set('eventType', eventType);
    if (traceId) query.set('traceId', traceId);
    if (limit !== undefined) query.set('limit', String(limit));
    const qs = query.toString();
    return unwrap(
      get<AuditEventsResponse>(
        `/api/v1/audit/events${qs ? `?${qs}` : ''}`,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }
}
