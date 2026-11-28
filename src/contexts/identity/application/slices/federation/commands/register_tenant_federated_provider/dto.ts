import { SafeTenantFederatedProviderDto } from '../../../../../domain/entities/tenant_federated_provider/entity';

export interface RegisterTenantFederatedProviderResult {
  readonly created: boolean;
  readonly provider: SafeTenantFederatedProviderDto;
}
