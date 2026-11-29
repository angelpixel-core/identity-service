import type { AuthContextParams } from './common';

export interface ClientTenantBinding {
  id: string;
  clientId: string;
  tenantId: string;
  customDomain?: string | null;
  allowedRedirectUris?: string[];
  allowedCorsOrigins?: string[];
  isActive?: boolean;
  [key: string]: unknown;
}

export interface ListBindingsParams extends AuthContextParams {
  clientId: string;
}

export interface ListBindingsResponse {
  count: number;
  bindings: ClientTenantBinding[];
}

export interface CreateBindingParams extends AuthContextParams {
  clientId: string;
  /** Tenant a vincular; por defecto el tenant del llamador. */
  bindingTenantId?: string;
  customDomain?: string | null;
  allowedRedirectUris?: string[];
  allowedCorsOrigins?: string[];
}

export interface UpdateBindingParams extends AuthContextParams {
  clientId: string;
  bindingId: string;
  customDomain?: string | null;
  allowedRedirectUris?: string[];
  allowedCorsOrigins?: string[];
  isActive?: boolean;
}

export interface RevokeBindingParams extends AuthContextParams {
  clientId: string;
  bindingId: string;
}

export interface RevokeBindingResponse {
  revoked: boolean;
  bindingId: string;
}
