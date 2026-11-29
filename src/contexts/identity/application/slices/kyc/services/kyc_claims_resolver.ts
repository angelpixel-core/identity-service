import { KycStatus } from '../../../../domain/entities/kyc_verification/entity';
import { UserKycVerificationRepositoryPort } from '../../../../domain/ports/repositories/user_kyc_verification_repository_port';
import { TenantPolicy } from '../../../../domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '../../../../domain/ports/repositories/tenant_policy_repository_port';
import { TenantId } from '../../../../domain/value_objects/tenant_id/value';

/**
 * Servicio de aplicación para proyectar claims KYC (kyc_verified, kyc_status) en JWT RFC 9068.
 */
export class KycClaimsResolver {
  constructor(
    private readonly kycRepository: UserKycVerificationRepositoryPort,
    private readonly policyRepository?: TenantPolicyRepositoryPort
  ) {}

  public async resolveClaims(
    userId: string,
    tenantIdRaw: string,
    now: Date = new Date()
  ): Promise<{ readonly kyc_verified: boolean; readonly kyc_status: KycStatus } | null> {
    const tenantId = TenantId.create(tenantIdRaw);
    const verification = await this.kycRepository.findByUserAndTenant(userId, tenantId);
    if (verification) {
      return verification.toJwtClaims(now);
    }

    if (this.policyRepository) {
      const persisted = await this.policyRepository.findByTenantId(tenantId);
      const policy = persisted ?? TenantPolicy.defaultFor(tenantId);
      if (policy.getKycPolicy().required) {
        return { kyc_verified: false, kyc_status: 'UNVERIFIED' };
      }
    }

    return null;
  }
}
