import { normalizeCustomDomain } from '../../../domain/entities/client_tenant_binding/entity';
import { ClientTenantBindingRepositoryPort } from '../../../domain/ports/repositories/client_tenant_binding_repository_port';
import { DomainValidationError } from '../../../domain/exceptions/user/error';
import { OAuth2AuthenticationError } from '../../../domain/exceptions/oauth2/error';
import { SecurityAuditLoggerPort } from '../../ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '../../../infrastructure/logging/memory_security_audit_logger';
import { CacheProviderPort } from '../../ports/cache/cache_provider_port';
import { invalidateAuthConfigCacheForTenant } from '../../queries/get_public_auth_config/handler';
import {
  ClientTenantBindingDTO,
  toClientTenantBindingDTO,
} from '../../dtos/client_tenant_binding/dto';

export interface UpdateClientTenantBindingCommand {
  readonly bindingId: string;
  readonly clientId: string;
  readonly callerTenantId: string;
  readonly isRootOperator?: boolean;
  readonly customDomain?: string | null;
  readonly allowedRedirectUris?: string[];
  readonly allowedCorsOrigins?: string[];
  readonly isActive?: boolean;
  readonly actorUserId?: string;
}

export class UpdateClientTenantBindingCommandHandler {
  constructor(
    private readonly bindingRepository: ClientTenantBindingRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger(),
    private readonly cacheProvider?: CacheProviderPort
  ) {}

  public async execute(cmd: UpdateClientTenantBindingCommand): Promise<ClientTenantBindingDTO> {
    const binding = await this.bindingRepository.findById(cmd.bindingId);
    if (!binding || binding.getClientId().getValue() !== cmd.clientId) {
      const notFound = new DomainValidationError(`Binding "${cmd.bindingId}" was not found`);
      (notFound as Error & { statusCode?: number }).statusCode = 404;
      throw notFound;
    }

    if (!cmd.isRootOperator && binding.getTenantId().getValue() !== cmd.callerTenantId) {
      throw new OAuth2AuthenticationError(
        'access_denied',
        'Forbidden: cannot modify binding belonging to another tenant',
        403
      );
    }

    if (cmd.customDomain !== undefined) {
      const normalized = normalizeCustomDomain(cmd.customDomain);
      if (normalized) {
        const owner = await this.bindingRepository.findByCustomDomain(normalized);
        if (owner && owner.getId() !== binding.getId()) {
          const conflict = new DomainValidationError(
            `Custom domain "${normalized}" is already bound to another tenant/client`
          );
          (conflict as Error & { statusCode?: number }).statusCode = 409;
          throw conflict;
        }
      }
    }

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
