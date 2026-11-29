import {
  TenantPolicy,
} from '@identity/domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '@identity/domain/ports/repositories/tenant_policy_repository_port';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';
import { TenantPolicyDTO, toTenantPolicyDTO } from '@identity/application/slices/tenants/queries/get_tenant_policy/dto';
import { CacheProviderPort } from '@identity/application/ports/cache/cache_provider_port';
import { invalidateAuthConfigCacheForTenant } from '@identity/application/slices/auth_users/queries/get_public_auth_config/handler';
import { UpsertTenantPolicyCommand } from './command';

export type { UpsertTenantPolicyCommand } from './command';
export type { UpsertTenantPolicyResult } from './dto';

/**
 * Command Handler: UpsertTenantPolicy (US-30)
 * Solo system:superadmin o tenant_admin/admin del propio tenant pueden mutar la política.
 */
export class UpsertTenantPolicyCommandHandler {
  constructor(
    private readonly policyRepository: TenantPolicyRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger(),
    private readonly cacheProvider?: CacheProviderPort
  ) {}

  private assertCanModifyPolicy(cmd: UpsertTenantPolicyCommand, targetTenant: TenantId): void {
    const roles = cmd.callerRoles ?? [];
    const isTenantAdmin =
      targetTenant.getValue() === cmd.callerTenantId &&
      (roles.includes('tenant_admin') || roles.includes('admin'));

    if (!cmd.isRootOperator && !isTenantAdmin) {
      throw new OAuth2AuthenticationError(
        'access_denied',
        `Forbidden: tenant_admin or system:superadmin role required to modify policy for "${targetTenant.getValue()}"`,
        403
      );
    }
  }

  private async emitPolicyAuditEvents(
    cmd: UpsertTenantPolicyCommand,
    targetTenant: TenantId,
    beforeSnapshot: TenantPolicyDTO,
    afterSnapshot: TenantPolicyDTO
  ): Promise<void> {
    await this.auditLogger.logEvent({
      eventType: 'TENANT_POLICY_UPDATED',
      severity: 'INFO',
      status: 'SUCCESS',
      tenantId: targetTenant.getValue(),
      actor: { userId: cmd.actorId, type: cmd.isRootOperator ? 'OPERATOR' : 'USER' },
      timestamp: new Date(),
      details: {
        before: {
          requiredAttributes: beforeSnapshot.requiredAttributes,
          kycPolicy: beforeSnapshot.kycPolicy,
          allowedAuthMethods: beforeSnapshot.allowedAuthMethods,
        },
        after: {
          requiredAttributes: afterSnapshot.requiredAttributes,
          kycPolicy: afterSnapshot.kycPolicy,
          allowedAuthMethods: afterSnapshot.allowedAuthMethods,
        },
      },
    });

    if (cmd.isRootOperator && targetTenant.getValue() !== 'system') {
      await this.auditLogger.logEvent({
        eventType: 'PLATFORM_OPERATOR_CROSS_TENANT_ACTION',
        severity: 'INFO',
        status: 'GRANTED_ELEVATED',
        tenantId: targetTenant.getValue(),
        actor: { userId: cmd.actorId, type: 'OPERATOR' },
        timestamp: new Date(),
        details: {
          action: 'UPSERT_TENANT_POLICY',
          targetTenantId: targetTenant.getValue(),
        },
      });
    }
  }

  public async execute(cmd: UpsertTenantPolicyCommand): Promise<TenantPolicyDTO> {
    const targetTenant = TenantId.create(cmd.targetTenantId);
    this.assertCanModifyPolicy(cmd, targetTenant);

    const existing = await this.policyRepository.findByTenantId(targetTenant);
    const beforeSnapshot = existing
      ? toTenantPolicyDTO(existing, false)
      : toTenantPolicyDTO(TenantPolicy.defaultFor(targetTenant), true);

    const policy = existing
      ? existing
      : TenantPolicy.create({
          tenantId: targetTenant,
          requiredAttributes: cmd.requiredAttributes,
          kycPolicy: cmd.kycPolicy,
          allowedAuthMethods: cmd.allowedAuthMethods,
          updatedBy: cmd.actorId,
        });

    if (existing) {
      policy.update({
        requiredAttributes: cmd.requiredAttributes,
        kycPolicy: cmd.kycPolicy,
        allowedAuthMethods: cmd.allowedAuthMethods,
        updatedBy: cmd.actorId,
      });
    }

    await this.policyRepository.save(policy);
    await invalidateAuthConfigCacheForTenant(this.cacheProvider, targetTenant.getValue());
    const afterSnapshot = toTenantPolicyDTO(policy, false);
    await this.emitPolicyAuditEvents(cmd, targetTenant, beforeSnapshot, afterSnapshot);

    return afterSnapshot;
  }
}
