import type { AuthContextParams } from './common';

export interface TenantRequiredAttributes {
  phone?: boolean;
  [key: string]: unknown;
}

export interface TenantKycPolicy {
  required?: boolean;
  minLevel?: string;
  [key: string]: unknown;
}

export interface TenantAllowedAuthMethods {
  password?: boolean;
  passkeys?: boolean;
  federatedOidc?: boolean;
  [key: string]: unknown;
}

export interface TenantPolicy {
  tenantId: string;
  requiredAttributes: TenantRequiredAttributes;
  kycPolicy: TenantKycPolicy;
  allowedAuthMethods: TenantAllowedAuthMethods;
  updatedAt: string;
  updatedBy: string;
  isDefault: boolean;
}

export interface GetTenantPolicyParams extends AuthContextParams {
  /** Tenant objetivo (path). */
  targetTenantId: string;
}

export interface UpsertTenantPolicyParams extends GetTenantPolicyParams {
  requiredAttributes?: TenantRequiredAttributes;
  kycPolicy?: TenantKycPolicy;
  allowedAuthMethods?: TenantAllowedAuthMethods;
}

export interface TenantFederatedProvider {
  providerKey: string;
  displayName: string;
  protocol: 'oidc' | 'oauth2';
  issuerUrl: string;
  clientId: string;
  enabled?: boolean;
  scopes?: string[];
  [key: string]: unknown;
}

export interface ListTenantProvidersResponse {
  providers?: TenantFederatedProvider[];
  [key: string]: unknown;
}

export interface UpsertTenantProviderParams extends GetTenantPolicyParams {
  providerKey: string;
  displayName: string;
  issuerUrl: string;
  clientId: string;
  protocol?: 'oidc' | 'oauth2';
  clientSecret?: string;
  authorizationEndpoint?: string | null;
  tokenEndpoint?: string | null;
  jwksUri?: string | null;
  scopes?: string[];
  enabled?: boolean;
}

export interface RemoveTenantProviderParams extends GetTenantPolicyParams {
  providerKey: string;
}
