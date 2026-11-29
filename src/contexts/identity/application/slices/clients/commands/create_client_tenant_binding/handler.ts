import crypto from 'crypto';
import {
  ClientTenantBinding,
  normalizeCustomDomain,
} from '@identity/domain/entities/client_tenant_binding/entity';
import { ClientTenantBindingRepositoryPort } from '@identity/domain/ports/repositories/client_tenant_binding_repository_port';
import { ClientApplicationRepositoryPort } from '@identity/domain/ports/repositories/client_application_repository_port';
import { ClientId } from '@identity/domain/value_objects/client_id/value';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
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

import type { CreateClientTenantBindingCommand } from './command';

export type { CreateClientTenantBindingCommand } from './command';

export class CreateClientTenantBindingCommandHandler {
  constructor(
    private readonly bindingRepository: ClientTenantBindingRepositoryPort,
    private readonly clientRepository: ClientApplicationRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger(),
    private readonly cacheProvider?: CacheProviderPort
  ) {}

  private async assertBindingPreconditions(
    cmd: CreateClientTenantBindingCommand,
    clientId: ClientId,
    tenantId: TenantId
  ): Promise<string | null> {
    if (!cmd.isRootOperator && tenantId.getValue() !== cmd.callerTenantId) {
      throw new OAuth2AuthenticationError(
        'access_denied',
        `Forbidden: cannot bind client "${clientId.getValue()}" to another tenant "${tenantId.getValue()}"`,
        403
      );
    }
    const client = await this.clientRepository.findByClientId(clientId);
    if (!client) {
      throw new ResourceNotFoundError(`Client application "${clientId.getValue()}" was not found`);
    }
    if (await this.bindingRepository.findByClientAndTenant(clientId, tenantId)) {
      throw new ResourceConflictError(
        `Binding already exists for client "${clientId.getValue()}" and tenant "${tenantId.getValue()}"`
      );
    }
    const normalizedDomain = normalizeCustomDomain(cmd.customDomain);
    if (normalizedDomain && (await this.bindingRepository.findByCustomDomain(normalizedDomain))) {
      throw new ResourceConflictError(
        `Custom domain "${normalizedDomain}" is already bound to another tenant/client`
      );
    }
    return normalizedDomain;
  }

  public async execute(cmd: CreateClientTenantBindingCommand): Promise<ClientTenantBindingDTO> {
    const clientId = ClientId.create(cmd.clientId);
    const tenantId = TenantId.create(cmd.tenantId);
    const normalizedDomain = await this.assertBindingPreconditions(cmd, clientId, tenantId);

    const binding = ClientTenantBinding.create({
      id: crypto.randomUUID(),
      clientId,
      tenantId,
      customDomain: normalizedDomain,
      allowedRedirectUris: cmd.allowedRedirectUris ?? [],
      allowedCorsOrigins: cmd.allowedCorsOrigins ?? [],
      isActive: true,
    });

    await this.bindingRepository.save(binding);
    await invalidateAuthConfigCacheForTenant(this.cacheProvider, binding.getTenantId().getValue());

    await this.auditLogger.logEvent({
      eventType: 'CLIENT_TENANT_BINDING_CREATED',
      severity: 'INFO',
      status: 'SUCCESS',
      tenantId: tenantId.getValue(),
      clientId: clientId.getValue(),
      actor: cmd.actorUserId
        ? { userId: cmd.actorUserId, type: cmd.isRootOperator ? 'OPERATOR' : 'USER' }
        : { type: 'SYSTEM' },
      timestamp: new Date(),
      details: {
        bindingId: binding.getId(),
        customDomain: binding.getCustomDomain(),
      },
    });

    return toClientTenantBindingDTO(binding);
  }
}
