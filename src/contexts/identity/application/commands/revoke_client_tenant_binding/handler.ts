import { ClientTenantBindingRepositoryPort } from '../../../domain/ports/repositories/client_tenant_binding_repository_port';
import { DomainValidationError } from '../../../domain/exceptions/user/error';
import { OAuth2AuthenticationError } from '../../../domain/exceptions/oauth2/error';
import { SecurityAuditLoggerPort } from '../../ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '../../../infrastructure/logging/memory_security_audit_logger';
import { CacheProviderPort } from '../../ports/cache/cache_provider_port';
import { invalidateAuthConfigCacheForTenant } from '../../queries/get_public_auth_config/handler';

export interface RevokeClientTenantBindingCommand {
  readonly bindingId: string;
  readonly clientId: string;
  readonly callerTenantId: string;
  readonly isRootOperator?: boolean;
  readonly actorUserId?: string;
}

export class RevokeClientTenantBindingCommandHandler {
  constructor(
    private readonly bindingRepository: ClientTenantBindingRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger(),
    private readonly cacheProvider?: CacheProviderPort
  ) {}

  public async execute(cmd: RevokeClientTenantBindingCommand): Promise<void> {
    const binding = await this.bindingRepository.findById(cmd.bindingId);
    if (!binding || binding.getClientId().getValue() !== cmd.clientId) {
      const notFound = new DomainValidationError(`Binding "${cmd.bindingId}" was not found`);
      (notFound as Error & { statusCode?: number }).statusCode = 404;
      throw notFound;
    }

    if (!cmd.isRootOperator && binding.getTenantId().getValue() !== cmd.callerTenantId) {
      throw new OAuth2AuthenticationError(
        'access_denied',
        'Forbidden: cannot revoke binding belonging to another tenant',
        403
      );
    }

    await this.bindingRepository.deleteById(binding.getId());
    await invalidateAuthConfigCacheForTenant(this.cacheProvider, binding.getTenantId().getValue());

    await this.auditLogger.logEvent({
      eventType: 'CLIENT_TENANT_BINDING_REVOKED',
      severity: 'WARN',
      status: 'SUCCESS',
      tenantId: binding.getTenantId().getValue(),
      clientId: binding.getClientId().getValue(),
      actor: cmd.actorUserId
        ? { userId: cmd.actorUserId, type: cmd.isRootOperator ? 'OPERATOR' : 'USER' }
        : { type: 'SYSTEM' },
      timestamp: new Date(),
      details: {
        bindingId: binding.getId(),
      },
    });
  }
}
