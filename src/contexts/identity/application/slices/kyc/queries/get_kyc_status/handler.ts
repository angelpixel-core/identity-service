import { KycLevel } from '@identity/domain/entities/kyc_verification/entity';
import { UserKycVerificationRepositoryPort } from '@identity/domain/ports/repositories/user_kyc_verification_repository_port';
import { TenantPolicy } from '@identity/domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '@identity/domain/ports/repositories/tenant_policy_repository_port';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { KycStatusDTO, toKycStatusDTO } from '@identity/application/slices/kyc/dtos/dto';
import { GetKycStatusQuery } from './query';

export type { GetKycStatusQuery } from './query';

export class GetKycStatusQueryHandler {
  constructor(
    private readonly kycRepository: UserKycVerificationRepositoryPort,
    private readonly policyRepository?: TenantPolicyRepositoryPort
  ) {}

  public async execute(
    queryOrUserId: string | GetKycStatusQuery,
    tenantIdRaw?: string
  ): Promise<KycStatusDTO> {
    const userId = typeof queryOrUserId === 'string' ? queryOrUserId : queryOrUserId.userId;
    const resolvedTenant = typeof queryOrUserId === 'string' ? tenantIdRaw! : queryOrUserId.tenantId;

    const tenantId = TenantId.create(resolvedTenant);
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
