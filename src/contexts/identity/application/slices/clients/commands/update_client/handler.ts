import { ClientApplicationRepositoryPort } from '@identity/domain/ports/repositories/client_application_repository_port';
import { ClientId } from '@identity/domain/value_objects/client_id/value';
import type { ClientApplication } from '@identity/domain/entities/client_application/aggregate';
import { OriginDomain } from '@identity/domain/value_objects/origin_domain/value';
import { DomainValidationError } from '@identity/domain/exceptions/user/error';
import { ResourceNotFoundError } from '@identity/domain/exceptions/resource/error';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';
import { ClientSafeViewDTO, toClientSafeViewDTO } from '../register_client/handler';
import { UpdateClientCommand } from './command';

/**
 * Caso de Uso (Command): Actualización de configuración o suspensión/reactivación de cliente OAuth2 (US-28).
 */
export class UpdateClientCommandHandler {
  constructor(
    private readonly clientRepository: ClientApplicationRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger()
  ) {}

  private applyStatusTransition(client: ClientApplication, status?: UpdateClientCommand['status']): void {
    if (status === undefined) return;
    if (status === 'suspended') {
      client.suspend();
      return;
    }
    if (status === 'active') {
      client.reactivate();
      return;
    }
    throw new DomainValidationError(
      `Invalid client status "${String(status)}". Allowed: active, suspended.`
    );
  }

  private applyConfigurationUpdates(client: ClientApplication, command: UpdateClientCommand): void {
    const patchKeys: (keyof UpdateClientCommand)[] = [
      'clientName',
      'allowedOrigins',
      'redirectUris',
      'allowedGrantTypes',
      'scopes',
    ];
    if (!patchKeys.some((k) => command[k] !== undefined)) return;

    client.updateConfiguration({
      clientName: command.clientName,
      allowedOrigins: command.allowedOrigins?.map((o) => OriginDomain.create(o)),
      redirectUris: command.redirectUris,
      allowedGrantTypes: command.allowedGrantTypes,
      scopes: command.scopes,
    });
  }

  public async execute(command: UpdateClientCommand): Promise<ClientSafeViewDTO> {
    const clientId = ClientId.create(command.clientId);
    const client = await this.clientRepository.findByClientId(clientId);
    if (!client) {
      throw new ResourceNotFoundError(`Client application "${clientId.getValue()}" was not found`);
    }
    if (!command.isRootOperator && client.getTenantId() !== command.tenantId) {
      throw new OAuth2AuthenticationError(
        'access_denied',
        `Forbidden: client "${clientId.getValue()}" does not belong to tenant "${command.tenantId}"`,
        403
      );
    }

    const prevStatus = client.getStatus();
    this.applyConfigurationUpdates(client, command);
    this.applyStatusTransition(client, command.status);

    await this.clientRepository.save(client);

    const newStatus = client.getStatus();
    const eventType =
      prevStatus !== newStatus
        ? newStatus === 'suspended'
          ? 'CLIENT_SUSPENDED'
          : 'CLIENT_REACTIVATED'
        : 'CLIENT_UPDATED';

    await this.auditLogger.logEvent({
      eventType,
      severity: newStatus === 'suspended' ? 'WARN' : 'INFO',
      status: 'SUCCESS',
      tenantId: client.getTenantId(),
      clientId: client.getClientId().getValue(),
      actor: command.actorUserId
        ? { userId: command.actorUserId, type: command.isRootOperator ? 'OPERATOR' : 'USER' }
        : { type: 'SYSTEM' },
      timestamp: new Date(),
      details: {
        status: newStatus,
        crossTenantOperator: Boolean(command.isRootOperator && client.getTenantId() !== command.tenantId),
      },
    });

    return toClientSafeViewDTO(client);
  }
}
