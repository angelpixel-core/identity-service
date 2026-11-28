import { ClientTenantBinding } from '../../../../../domain/entities/client_tenant_binding/entity';

export interface ClientTenantBindingDTO {
  readonly id: string;
  readonly clientId: string;
  readonly tenantId: string;
  readonly customDomain: string | null;
  readonly allowedRedirectUris: string[];
  readonly allowedCorsOrigins: string[];
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export function toClientTenantBindingDTO(binding: ClientTenantBinding): ClientTenantBindingDTO {
  return {
    id: binding.getId(),
    clientId: binding.getClientId().getValue(),
    tenantId: binding.getTenantId().getValue(),
    customDomain: binding.getCustomDomain(),
    allowedRedirectUris: binding.getAllowedRedirectUris(),
    allowedCorsOrigins: binding.getAllowedCorsOrigins().map((o) => o.getValue()),
    isActive: binding.isActive(),
    createdAt: binding.getCreatedAt().toISOString(),
    updatedAt: binding.getUpdatedAt().toISOString(),
  };
}
