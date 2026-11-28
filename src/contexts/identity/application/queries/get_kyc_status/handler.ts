import { KycLevel } from '../../../domain/entities/kyc_verification/entity';
import { UserKycVerificationRepositoryPort } from '../../../domain/ports/repositories/user_kyc_verification_repository_port';
import { TenantPolicy } from '../../../domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '../../../domain/ports/repositories/tenant_policy_repository_port';
import { TenantId } from '../../../domain/value_objects/tenant_id/value';
import { KycStatusDTO, toKycStatusDTO } from '../../dtos/kyc/dto';

export class GetKycStatusQueryHandler {
  constructor(
    private readonly kycRepository: UserKycVerificationRepositoryPort,
    private readonly policyRepository?: TenantPolicyRepositoryPort
  ) {}

  public async execute(userId: string, tenantIdRaw: string): Promise<KycStatusDTO> {
    const tenantId = TenantId.create(tenantIdRaw);
    const existing = await this.kycRepository.findByUserAndTenant(userId, tenantId);
    if (existing) {
      return toKycStatusDTO(existing);
    }

    let level: KycLevel = 'basic';
    if (this.policyRepository) {
      const persisted = await this.policyRepository.findByTenantId(tenantId);
      const policy = persisted ?? TenantPolicy.defaultFor(tenantId);
      level = policy.getKycPolicy().minLevel;
    }

    return {
      userId,
      tenantId: tenantId.getValue(),
      status: 'UNVERIFIED',
      level,
      kycVerified: false,
      providerRef: null,
      verifiedAt: null,
      expiresAt: null,
    };
  }
}
