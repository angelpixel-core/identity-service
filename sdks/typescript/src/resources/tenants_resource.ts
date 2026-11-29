import { HttpTransport, RequestOptions } from '../types/common';
import {
  GetTenantPolicyParams,
  ListTenantProvidersResponse,
  RemoveTenantProviderParams,
  TenantFederatedProvider,
  TenantPolicy,
  UpsertTenantPolicyParams,
  UpsertTenantProviderParams,
} from '../types/tenants';
import { authRequestOptions, requireMethod, seg, unwrap } from './request_helpers';

/** Política de tenant (US-30) y proveedores federados por tenant (US-33). */
export class TenantsResource {
  constructor(private readonly transport: HttpTransport) {}

  public async getPolicy(params: GetTenantPolicyParams, options?: RequestOptions): Promise<TenantPolicy> {
    const get = requireMethod(this.transport, 'get');
    const { token, tenantId, targetTenantId } = params;
    return unwrap(
      get<TenantPolicy>(
        `/api/v1/tenants/${seg(targetTenantId)}/policy`,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async upsertPolicy(
    params: UpsertTenantPolicyParams,
    options?: RequestOptions
  ): Promise<TenantPolicy> {
    const put = requireMethod(this.transport, 'put');
    const { token, tenantId, targetTenantId, ...fields } = params;
    return unwrap(
      put<TenantPolicy>(
        `/api/v1/tenants/${seg(targetTenantId)}/policy`,
        fields,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async listProviders(
    params: GetTenantPolicyParams,
    options?: RequestOptions
  ): Promise<ListTenantProvidersResponse> {
    const get = requireMethod(this.transport, 'get');
    const { token, tenantId, targetTenantId } = params;
    return unwrap(
      get<ListTenantProvidersResponse>(
        `/api/v1/tenants/${seg(targetTenantId)}/federation/providers`,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async upsertProvider(
    params: UpsertTenantProviderParams,
    options?: RequestOptions
  ): Promise<TenantFederatedProvider> {
    const { token, tenantId, targetTenantId, ...fields } = params;
    return unwrap(
      this.transport.post<TenantFederatedProvider>(
        `/api/v1/tenants/${seg(targetTenantId)}/federation/providers`,
        fields,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async removeProvider(
    params: RemoveTenantProviderParams,
    options?: RequestOptions
  ): Promise<Record<string, unknown>> {
    const del = requireMethod(this.transport, 'delete');
    const { token, tenantId, targetTenantId, providerKey } = params;
    return unwrap(
      del<Record<string, unknown>>(
        `/api/v1/tenants/${seg(targetTenantId)}/federation/providers/${seg(providerKey)}`,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }
}
