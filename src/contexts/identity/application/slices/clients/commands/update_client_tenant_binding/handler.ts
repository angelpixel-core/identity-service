import { normalizeCustomDomain } from '@identity/domain/entities/client_tenant_binding/entity';
import { ClientTenantBindingRepositoryPort } from '@identity/domain/ports/repositories/client_tenant_binding_repository_port';
import { ResourceNotFoundError, ResourceConflictError } from '@identity/domain/exceptions/resource/error';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';
import { CacheProviderPort } from '@identity/application/ports/cache/cache_provider_port';
import { invalidateAuthConfigCacheForTenant } from '@identity/application/slices/auth_users/queries/get_public_auth_config/handler';
import {
  ClientTenantBindingDTO,
  toClientTenantBindingDTO,
} from '@identity/application/slices/clients/dtos/client_tenant_binding/dto';

import type { UpdateClientTenantBindingCommand } from './command';

export type { UpdateClientTenantBindingCommand } from './command';

export class UpdateClientTenantBindingCommandHandler {
  constructor(
    private readonly bindingRepository: ClientTenantBindingRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger(),
    private readonly cacheProvider?: CacheProviderPort
  ) {}

  private async assertCustomDomainAvailable(
    customDomain: string | null | undefined,
    bindingId: string
  ): Promise<void> {
    if (customDomain === undefined) return;
    const normalized = normalizeCustomDomain(customDomain);
    if (!normalized) return;
    const owner = await this.bindingRepository.findByCustomDomain(normalized);
    if (owner && owner.getId() !== bindingId) {
      throw new ResourceConflictError(
        `Custom domain "${normalized}" is already bound to another tenant/client`
      );
    }
  }

  public async execute(cmd: UpdateClientTenantBindingCommand): Promise<ClientTenantBindingDTO> {
    const binding = await this.bindingRepository.findById(cmd.bindingId);
    if (!binding || binding.getClientId().getValue() !== cmd.clientId) {
      throw new ResourceNotFoundError(`Binding "${cmd.bindingId}" was not found`);
    }

    if (!cmd.isRootOperator && binding.getTenantId().getValue() !== cmd.callerTenantId) {
      throw new OAuth2AuthenticationError(
        'access_denied',
        'Forbidden: cannot modify binding belonging to another tenant',
        403
      );
    }

    await this.assertCustomDomainAvailable(cmd.customDomain, binding.getId());

    binding.update({
      customDomain: cmd.customDomain,
      allowedRedirectUris: cmd.allowedRedirectUris,
      allowedCorsOrigins: cmd.allowedCorsOrigins,
      isActive: cmd.isActive,
    });

    await this.bindingRepository.save(binding);
    await invalidateAuthConfigCacheForTenant(this.cacheProvider, binding.getTenantId().getValue());

    await this.auditLogger.logEvent({
      eventType: 'CLIENT_TENANT_BINDING_UPDATED',
      severity: 'INFO',
      status: 'SUCCESS',
      tenantId: binding.getTenantId().getValue(),
      clientId: binding.getClientId().getValue(),
      actor: cmd.actorUserId
        ? { userId: cmd.actorUserId, type: cmd.isRootOperator ? 'OPERATOR' : 'USER' }
        : { type: 'SYSTEM' },
      timestamp: new Date(),
      details: {
        bindingId: binding.getId(),
        customDomain: binding.getCustomDomain(),
        isActive: binding.isActive(),
      },
    });

    return toClientTenantBindingDTO(binding);
  }
}
