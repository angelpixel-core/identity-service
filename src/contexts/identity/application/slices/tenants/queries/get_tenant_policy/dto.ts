import {
  TenantAllowedAuthMethods,
  TenantKycPolicy,
  TenantPolicy,
  TenantRequiredAttributes,
} from '../../../../../domain/entities/tenant_policy/entity';

export interface TenantPolicyDTO {
  readonly tenantId: string;
  readonly requiredAttributes: TenantRequiredAttributes;
  readonly kycPolicy: TenantKycPolicy;
  readonly allowedAuthMethods: TenantAllowedAuthMethods;
  readonly updatedAt: string;
  readonly updatedBy: string;
  readonly isDefault: boolean;
}

export function toTenantPolicyDTO(policy: TenantPolicy, isDefault = false): TenantPolicyDTO {
  return {
    tenantId: policy.getTenantId().getValue(),
    requiredAttributes: policy.getRequiredAttributes(),
    kycPolicy: policy.getKycPolicy(),
    allowedAuthMethods: policy.getAllowedAuthMethods(),
    updatedAt: policy.getUpdatedAt().toISOString(),
    updatedBy: policy.getUpdatedBy(),
    isDefault,
  };
}
