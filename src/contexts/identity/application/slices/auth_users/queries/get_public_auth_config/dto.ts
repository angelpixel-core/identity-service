import type {
  KycMinLevel,
  TenantAllowedAuthMethods,
} from '@identity/domain/entities/tenant_policy/entity';
import type { FederatedProviderSummary } from '@identity/application/ports/federation/tenant_federated_providers_port';

export interface PublicAuthConfigDTO {
  readonly bindingId: string;
  readonly clientId: string;
  readonly tenantId: string;
  readonly customDomain: string | null;
  readonly allowedRedirectUris: readonly string[];
  readonly allowedCorsOrigins: readonly string[];
  readonly requiredFields: readonly ('email' | 'password' | 'phone')[];
  readonly allowedAuthMethods: TenantAllowedAuthMethods;
  readonly federatedProviders: readonly FederatedProviderSummary[];
  readonly kycRequired: boolean;
  readonly kycMinLevel: KycMinLevel;
}

export interface PublicAuthConfigResult {
  readonly dto: PublicAuthConfigDTO;
  readonly etag: string;
}
