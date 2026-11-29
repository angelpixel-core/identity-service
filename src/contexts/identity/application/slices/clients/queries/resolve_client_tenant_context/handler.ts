import { ClientTenantBindingRepositoryPort } from '@identity/domain/ports/repositories/client_tenant_binding_repository_port';
import { ClientApplicationRepositoryPort } from '@identity/domain/ports/repositories/client_application_repository_port';
import { ClientId } from '@identity/domain/value_objects/client_id/value';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { ClientTenantBinding } from '@identity/domain/entities/client_tenant_binding/entity';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';

import type { ResolveClientTenantContextQuery } from './query';
import type { ResolvedClientTenantContextDTO } from './dto';

export type { ResolveClientTenantContextQuery } from './query';
export type { ResolvedClientTenantContextDTO } from './dto';

/**
 * Query Handler: ResolveClientTenantContext (US-29)
 * Resuelve de forma explícita y fail-closed la combinación (client_id, tenant_id | domain)
 * contra client_tenant_bindings, validando redirect_uri y Origin.
 */
export class ResolveClientTenantContextQueryHandler {
  constructor(
    private readonly bindingRepository: ClientTenantBindingRepositoryPort,
    private readonly clientRepository: ClientApplicationRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger()
  ) {}

  private async logViolation(
    query: ResolveClientTenantContextQuery,
    reason: string
  ): Promise<void> {
    await this.auditLogger.logEvent({
      eventType: 'CLIENT_TENANT_BINDING_VIOLATION',
      severity: 'ALERT',
      status: 'DENIED',
      tenantId: query.tenantId,
      clientId: query.clientId,
      ip: query.ip,
      timestamp: new Date(),
      reason,
      details: {
        domain: query.domain ?? null,
        redirectUri: query.redirectUri ?? null,
        origin: query.origin ?? null,
      },
    });
  }

  private parseClientIdOrThrow(rawClientId: string | undefined): ClientId {
    if (!rawClientId || !rawClientId.trim()) {
      throw new OAuth2AuthenticationError('invalid_request', 'Missing client_id parameter', 400);
    }
    try {
      return ClientId.create(rawClientId);
    } catch {
      throw new OAuth2AuthenticationError('invalid_client', 'Invalid client_id format', 400);
    }
  }

  private async resolveBindingByTenantOrDomain(
    query: ResolveClientTenantContextQuery,
    clientId: ClientId
  ): Promise<ClientTenantBinding | null> {
    const tenantStr = query.tenantId?.trim();
    const domainStr = query.domain?.trim();
    if (!tenantStr) {
      return domainStr ? this.bindingRepository.findByClientAndDomain(clientId, domainStr) : null;
    }

    let tenantId: TenantId;
    try {
      tenantId = TenantId.create(tenantStr);
    } catch {
      await this.logViolation(query, 'Invalid tenant_id format');
      throw new OAuth2AuthenticationError('forbidden_tenant_client_binding', 'Invalid tenant_id format', 403);
    }
    const binding = await this.bindingRepository.findByClientAndTenant(clientId, tenantId);
    if (binding && domainStr) {
      const domainBinding = await this.bindingRepository.findByClientAndDomain(clientId, domainStr);
      if (!domainBinding || domainBinding.getId() !== binding.getId()) {
        await this.logViolation(query, 'tenant_id and domain do not match the same binding');
        throw new OAuth2AuthenticationError('forbidden_tenant_client_binding', 'Mismatch between tenant_id and domain binding', 403);
      }
    }
    return binding;
  }

  private async assertBindingAllowsNavigation(
    query: ResolveClientTenantContextQuery,
    binding: ClientTenantBinding
  ): Promise<void> {
    if (query.redirectUri?.trim() && !binding.matchesRedirectUri(query.redirectUri)) {
      await this.logViolation(query, `redirect_uri "${query.redirectUri}" not in binding allowlist`);
      throw new OAuth2AuthenticationError(
        'invalid_redirect_uri',
        `redirect_uri "${query.redirectUri}" is not authorized for this client-tenant binding`,
        400
      );
    }
    if (query.origin?.trim() && !binding.matchesCorsOrigin(query.origin)) {
      await this.logViolation(query, `Origin "${query.origin}" not in binding CORS allowlist`);
      throw new OAuth2AuthenticationError(
        'forbidden_tenant_client_binding',
        `Origin "${query.origin}" is not authorized for this client-tenant binding`,
        403
      );
    }
  }

  public async execute(
    query: ResolveClientTenantContextQuery
  ): Promise<ResolvedClientTenantContextDTO> {
    const clientId = this.parseClientIdOrThrow(query.clientId);
    if (!query.tenantId?.trim() && !query.domain?.trim()) {
      await this.logViolation(query, 'Missing explicit tenant_id or domain');
      throw new OAuth2AuthenticationError(
        'forbidden_tenant_client_binding',
        'Explicit tenant_id or domain is required to resolve client binding',
        403
      );
    }

    const client = await this.clientRepository.findByClientId(clientId);
    if (!client || !client.isActive()) {
      await this.logViolation(query, 'Client application not found or suspended');
      throw new OAuth2AuthenticationError(
        'forbidden_tenant_client_binding',
        `Client "${clientId.getValue()}" is missing or suspended`,
        403
      );
    }

    const binding = await this.resolveBindingByTenantOrDomain(query, clientId);
    if (!binding || !binding.isActive()) {
      await this.logViolation(query, 'No active client-tenant binding found');
      throw new OAuth2AuthenticationError(
        'forbidden_tenant_client_binding',
        `Client "${clientId.getValue()}" is not bound to the requested tenant/domain`,
        403
      );
    }

    await this.assertBindingAllowsNavigation(query, binding);

    return {
      bindingId: binding.getId(),
      clientId: binding.getClientId().getValue(),
      tenantId: binding.getTenantId().getValue(),
      customDomain: binding.getCustomDomain(),
      allowedRedirectUris: binding.getAllowedRedirectUris(),
      allowedCorsOrigins: binding.getAllowedCorsOrigins().map((o) => o.getValue()),
    };
  }

  private async hasRegisteredBindingsForClient(rawClientId?: string): Promise<boolean> {
    if (!rawClientId?.trim()) return false;
    try {
      const existingBindings = await this.bindingRepository.findByClientId(ClientId.create(rawClientId));
      return existingBindings.length > 0;
    } catch {
      return false;
    }
  }

  /**
   * Resuelve el contexto solo cuando existen parámetros explícitos (tenantId/domain)
   * o bindings registrados para el clientId; en caso contrario retorna null.
   */
  public async resolveIfBoundOrExplicit(
    query: ResolveClientTenantContextQuery
  ): Promise<ResolvedClientTenantContextDTO | null> {
    const hasExplicitParams = Boolean(query.tenantId?.trim() || query.domain?.trim());
    if (!hasExplicitParams && !(await this.hasRegisteredBindingsForClient(query.clientId))) {
      return null;
    }
    return this.execute(query);
  }
}
