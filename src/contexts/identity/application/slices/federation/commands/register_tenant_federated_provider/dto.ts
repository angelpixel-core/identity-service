import { SafeTenantFederatedProviderDto } from '@identity/domain/entities/tenant_federated_provider/entity';

export interface RegisterTenantFederatedProviderResult {
  readonly created: boolean;
  readonly provider: SafeTenantFederatedProviderDto;
}
