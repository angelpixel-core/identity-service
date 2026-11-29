import {
  KycMinLevel,
  TenantAllowedAuthMethods,
  TenantKycPolicy,
  TenantRequiredAttributes,
} from '../../../../../domain/entities/tenant_policy/entity';

export interface UpsertTenantPolicyCommand {
  readonly targetTenantId: string;
  readonly callerTenantId: string;
  readonly callerRoles?: readonly string[];
  readonly isRootOperator?: boolean;
  readonly actorId: string;
  readonly requiredAttributes?: Partial<TenantRequiredAttributes>;
  readonly kycPolicy?: Partial<TenantKycPolicy> & { minLevel?: KycMinLevel };
  readonly allowedAuthMethods?: Partial<TenantAllowedAuthMethods>;
}
