import {
  KycLevel,
  KycStatus,
  UserKycVerification,
} from '../../../../domain/entities/kyc_verification/entity';

export interface KycStatusDTO {
  readonly userId: string;
  readonly tenantId: string;
  readonly status: KycStatus;
  readonly level: KycLevel;
  readonly kycVerified: boolean;
  readonly providerRef: string | null;
  readonly verifiedAt: string | null;
  readonly expiresAt: string | null;
}

export function toKycStatusDTO(v: UserKycVerification, now: Date = new Date()): KycStatusDTO {
  const claims = v.toJwtClaims(now);
  return {
    userId: v.getUserId(),
    tenantId: v.getTenantId().getValue(),
    status: claims.kyc_status,
    level: v.getLevel(),
    kycVerified: claims.kyc_verified,
    providerRef: v.getProviderRef(),
    verifiedAt: v.getVerifiedAt()?.toISOString() ?? null,
    expiresAt: v.getExpiresAt()?.toISOString() ?? null,
  };
}
