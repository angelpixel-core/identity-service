import crypto from 'crypto';
import {
  ClientApplication,
  ClientProfile,
  ClientStatus,
  ClientType,
} from '@identity/domain/entities/client_application/aggregate';
import { ClientApplicationRepositoryPort } from '@identity/domain/ports/repositories/client_application_repository_port';
import { ClientId } from '@identity/domain/value_objects/client_id/value';
import { OriginDomain } from '@identity/domain/value_objects/origin_domain/value';
import { DomainValidationError } from '@identity/domain/exceptions/user/error';
import { ResourceConflictError } from '@identity/domain/exceptions/resource/error';
import { HashProviderPort } from '@identity/application/ports/security/hash_provider_port';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';
import { RegisterClientCommand } from './command';

export interface ClientSafeViewDTO {
  readonly id: string;
  readonly tenantId: string;
  readonly clientId: string;
  readonly clientName: string;
  readonly clientType: ClientType;
  readonly clientProfile: ClientProfile;
  readonly status: ClientStatus;
  readonly isActive: boolean;
  readonly allowedOrigins: string[];
  readonly redirectUris: string[];
  readonly allowedGrantTypes: string[];
  readonly scopes: string[];
  readonly secretGraceExpiresAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RegisterClientResultDTO extends ClientSafeViewDTO {
  readonly clientSecret?: string;
}

const PROFILE_MAP: Record<string, { clientType: ClientType; clientProfile: ClientProfile }> = {
  spa: { clientType: 'public', clientProfile: 'spa' },
  native: { clientType: 'public', clientProfile: 'native' },
  web: { clientType: 'confidential', clientProfile: 'web' },
  m2m: { clientType: 'confidential', clientProfile: 'm2m' },
};

export function resolveClientTypeAndProfile(
  rawType?: ClientType | ClientProfile,
  rawProfile?: ClientProfile
): { clientType: ClientType; clientProfile: ClientProfile } {
  const candidate = rawProfile ?? rawType ?? 'spa';
  if (PROFILE_MAP[candidate]) return PROFILE_MAP[candidate];
  if (candidate === 'public') return { clientType: 'public', clientProfile: rawProfile ?? 'spa' };
  if (candidate === 'confidential') return { clientType: 'confidential', clientProfile: rawProfile ?? 'm2m' };
  throw new DomainValidationError(
    `Invalid clientType/clientProfile: "${String(candidate)}". Allowed: spa, web, native, m2m, public, confidential.`
  );
}

export function toClientSafeViewDTO(client: ClientApplication): ClientSafeViewDTO {
  return {
    id: client.getId(),
    tenantId: client.getTenantId(),
    clientId: client.getClientId().getValue(),
    clientName: client.getClientName(),
    clientType: client.getClientType(),
    clientProfile: client.getClientProfile(),
    status: client.getStatus(),
    isActive: client.isActive(),
    allowedOrigins: client.getAllowedOrigins().map((o) => o.getValue()),
    redirectUris: client.getRedirectUris(),
    allowedGrantTypes: client.getAllowedGrantTypes(),
    scopes: client.getScopes(),
    secretGraceExpiresAt: client.getSecretGraceExpiresAt()
      ? client.getSecretGraceExpiresAt()!.toISOString()
      : null,
    createdAt: client.getCreatedAt().toISOString(),
    updatedAt: client.getUpdatedAt().toISOString(),
  };
}

/**
 * Caso de Uso (Command): Alta de una aplicación cliente OAuth2/OIDC (US-28).
 */
export class RegisterClientCommandHandler {
  constructor(
    private readonly clientRepository: ClientApplicationRepositoryPort,
    private readonly hashProvider: HashProviderPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger()
  ) {}

  private buildClientId(command: RegisterClientCommand): ClientId {
    const slug =
      command.clientName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 28) || 'client';
    const rawClientId = command.clientId?.trim() || `${slug}-${crypto.randomBytes(3).toString('hex')}`;
    return ClientId.create(rawClientId);
  }

  private async issueClientSecretIfConfidential(
    clientType: ClientType
  ): Promise<{ plainSecret?: string; clientSecretHash: string | null }> {
    if (clientType !== 'confidential') return { clientSecretHash: null };
    const plainSecret = crypto.randomBytes(32).toString('base64url');
    const clientSecretHash = await this.hashProvider.hash(plainSecret);
    return { plainSecret, clientSecretHash };
  }

  private resolveGrantsAndScopes(
    command: RegisterClientCommand,
    clientProfile: ClientProfile
  ): { allowedGrantTypes: string[]; scopes: string[] } {
    const defaultGrantTypes =
      clientProfile === 'm2m' ? ['client_credentials'] : ['authorization_code', 'refresh_token'];
    const defaultScopes = clientProfile === 'm2m' ? ['identity:read'] : ['openid', 'profile'];
    return {
      allowedGrantTypes: command.allowedGrantTypes?.length ? command.allowedGrantTypes : defaultGrantTypes,
      scopes: command.scopes?.length ? command.scopes : defaultScopes,
    };
  }

  public async execute(command: RegisterClientCommand): Promise<RegisterClientResultDTO> {
    const tenantId = command.tenantId?.trim();
    if (!tenantId) {
      throw new DomainValidationError('tenantId is required to register a client');
    }

    const { clientType, clientProfile } = resolveClientTypeAndProfile(
      command.clientType,
      command.clientProfile
    );
    const clientId = this.buildClientId(command);
    if (await this.clientRepository.findByClientId(clientId)) {
      throw new ResourceConflictError(`Client application "${clientId.getValue()}" already exists`);
    }

    const allowedOrigins = (command.allowedOrigins || []).map((o) => OriginDomain.create(o));
    const { allowedGrantTypes, scopes } = this.resolveGrantsAndScopes(command, clientProfile);
    const { plainSecret, clientSecretHash } = await this.issueClientSecretIfConfidential(clientType);

    const client = ClientApplication.create({
      id: crypto.randomUUID(),
      tenantId,
      clientId,
      clientSecretHash,
      clientName: command.clientName,
      clientType,
      clientProfile,
      allowedOrigins,
      redirectUris: command.redirectUris ?? [],
      allowedGrantTypes,
      scopes,
      status: 'active',
    });

    await this.clientRepository.save(client);
    await this.emitClientCreatedAudit(client, tenantId, command.actorUserId);

    const dto = toClientSafeViewDTO(client);
    return plainSecret ? { ...dto, clientSecret: plainSecret } : dto;
  }

  private async emitClientCreatedAudit(
    client: ClientApplication,
    tenantId: string,
    actorUserId?: string
  ): Promise<void> {
    await this.auditLogger.logEvent({
      eventType: 'CLIENT_CREATED',
      severity: 'INFO',
      status: 'SUCCESS',
      tenantId,
      clientId: client.getClientId().getValue(),
      actor: actorUserId ? { userId: actorUserId, type: 'USER' } : { type: 'SYSTEM' },
      timestamp: new Date(),
      details: {
        clientProfile: client.getClientProfile(),
        clientType: client.getClientType(),
        scopes: client.getScopes(),
      },
    });
  }
}
