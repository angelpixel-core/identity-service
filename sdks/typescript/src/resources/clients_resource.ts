import { AuthContextParams, HttpTransport, RequestOptions } from '../types/common';
import {
  ListClientsResponse,
  RegisterClientParams,
  RegisterClientResponse,
  RotateClientSecretParams,
  RotateClientSecretResponse,
  OAuth2ClientSummary,
  UpdateClientParams,
} from '../types/clients';
import { authRequestOptions, requireMethod, seg, unwrap } from './request_helpers';

/** Gestión de clientes OAuth2 del tenant (US-03, US-28). */
export class ClientsResource {
  constructor(private readonly transport: HttpTransport) {}

  public async list(params: AuthContextParams, options?: RequestOptions): Promise<ListClientsResponse> {
    const get = requireMethod(this.transport, 'get');
    return unwrap(get<ListClientsResponse>('/api/v1/clients', authRequestOptions(params, options)));
  }

  public async register(
    params: RegisterClientParams,
    options?: RequestOptions
  ): Promise<RegisterClientResponse> {
    const { token, tenantId, targetTenantId, ...fields } = params;
    const body = targetTenantId ? { ...fields, tenantId: targetTenantId } : fields;
    return unwrap(
      this.transport.post<RegisterClientResponse>(
        '/api/v1/clients',
        body,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async update(params: UpdateClientParams, options?: RequestOptions): Promise<OAuth2ClientSummary> {
    const patch = requireMethod(this.transport, 'patch');
    const { token, tenantId, clientId, ...fields } = params;
    return unwrap(
      patch<OAuth2ClientSummary>(
        `/api/v1/clients/${seg(clientId)}`,
        fields,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async rotateSecret(
    params: RotateClientSecretParams,
    options?: RequestOptions
  ): Promise<RotateClientSecretResponse> {
    const { token, tenantId, clientId, gracePeriodSeconds } = params;
    return unwrap(
      this.transport.post<RotateClientSecretResponse>(
        `/api/v1/clients/${seg(clientId)}/rotate-secret`,
        { gracePeriodSeconds },
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }
}
