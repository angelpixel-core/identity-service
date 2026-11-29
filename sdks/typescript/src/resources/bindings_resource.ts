import { HttpTransport, RequestOptions } from '../types/common';
import {
  ClientTenantBinding,
  CreateBindingParams,
  ListBindingsParams,
  ListBindingsResponse,
  RevokeBindingParams,
  RevokeBindingResponse,
  UpdateBindingParams,
} from '../types/bindings';
import { authRequestOptions, requireMethod, seg, unwrap } from './request_helpers';

/** Vínculos N:M cliente ↔ tenant (US-29). */
export class BindingsResource {
  constructor(private readonly transport: HttpTransport) {}

  public async list(params: ListBindingsParams, options?: RequestOptions): Promise<ListBindingsResponse> {
    const get = requireMethod(this.transport, 'get');
    const { token, tenantId, clientId } = params;
    return unwrap(
      get<ListBindingsResponse>(
        `/api/v1/clients/${seg(clientId)}/bindings`,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async create(params: CreateBindingParams, options?: RequestOptions): Promise<ClientTenantBinding> {
    const { token, tenantId, clientId, bindingTenantId, ...fields } = params;
    const body = bindingTenantId ? { ...fields, tenantId: bindingTenantId } : fields;
    return unwrap(
      this.transport.post<ClientTenantBinding>(
        `/api/v1/clients/${seg(clientId)}/bindings`,
        body,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async update(params: UpdateBindingParams, options?: RequestOptions): Promise<ClientTenantBinding> {
    const patch = requireMethod(this.transport, 'patch');
    const { token, tenantId, clientId, bindingId, ...fields } = params;
    return unwrap(
      patch<ClientTenantBinding>(
        `/api/v1/clients/${seg(clientId)}/bindings/${seg(bindingId)}`,
        fields,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async revoke(params: RevokeBindingParams, options?: RequestOptions): Promise<RevokeBindingResponse> {
    const del = requireMethod(this.transport, 'delete');
    const { token, tenantId, clientId, bindingId } = params;
    return unwrap(
      del<RevokeBindingResponse>(
        `/api/v1/clients/${seg(clientId)}/bindings/${seg(bindingId)}`,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }
}
