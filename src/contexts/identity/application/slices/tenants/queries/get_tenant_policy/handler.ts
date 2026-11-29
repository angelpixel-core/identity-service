import { TenantPolicy } from '../../../../../domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '../../../../../domain/ports/repositories/tenant_policy_repository_port';
import { TenantId } from '../../../../../domain/value_objects/tenant_id/value';
import { OAuth2AuthenticationError } from '../../../../../domain/exceptions/oauth2/error';
import { GetTenantPolicyQuery } from './query';
import { TenantPolicyDTO, toTenantPolicyDTO } from './dto';

export type { GetTenantPolicyQuery } from './query';
export type { TenantPolicyDTO } from './dto';
export { toTenantPolicyDTO } from './dto';

/**
 * Query Handler: GetTenantPolicy (US-30)
 */
export class GetTenantPolicyQueryHandler {
  constructor(private readonly policyRepository: TenantPolicyRepositoryPort) {}

  public async execute(query: GetTenantPolicyQuery): Promise<TenantPolicyDTO> {
    const targetTenant = TenantId.create(query.targetTenantId);

    if (!query.isRootOperator && targetTenant.getValue() !== query.callerTenantId) {
      throw new OAuth2AuthenticationError(
        'access_denied',
        `Forbidden: cannot read policy for tenant "${targetTenant.getValue()}"`,
        403
      );
    }

    const existing = await this.policyRepository.findByTenantId(targetTenant);
    if (!existing) {
      return toTenantPolicyDTO(TenantPolicy.defaultFor(targetTenant), true);
    }

    return toTenantPolicyDTO(existing, false);
  }
}
