import { ClientApplicationRepositoryPort } from '@identity/domain/ports/repositories/client_application_repository_port';
import { CacheProviderPort } from '@identity/application/ports/cache/cache_provider_port';
import { ClientId } from '@identity/domain/value_objects/client_id/value';
import { OriginDomain } from '@identity/domain/value_objects/origin_domain/value';
import { DomainValidationError } from '@identity/domain/exceptions/user/error';
import { ValidateClientOriginQuery } from './query';
import {
  CachedRegisteredClientDTO,
  ClientValidationResultDTO,
} from '@identity/application/slices/clients/dtos/client_validation/dto';

/**
 * Caso de uso (Read Slice): Validación de aplicación cliente registrada y origen permitido con patrón Cache-Aside.
 * 1. Valida formato de `clientId` mediante el Value Object `ClientId`.
 * 2. Intenta recuperar el snapshot sanitizado del cliente desde la caché (`registered_client:{clientId}`).
 * 3. Ante Cache Miss, consulta `ClientApplicationRepositoryPort` y almacena el snapshot sin secretos con TTL (default 300s).
 * 4. Evalúa estado activo (`isActive`) y concordancia de `OriginDomain`.
 */
export class ValidateClientOriginQueryHandler {
  constructor(
    private readonly clientRepository: ClientApplicationRepositoryPort,
    private readonly cacheProvider: CacheProviderPort,
    private readonly defaultTtlSeconds: number = 300
  ) {}

  private async resolveClientSnapshot(clientId: ClientId): Promise<CachedRegisteredClientDTO | null> {
    const cacheKey = `registered_client:${clientId.getValue()}`;
    const cached = await this.cacheProvider.get<CachedRegisteredClientDTO>(cacheKey);
    if (cached) return cached;

    const client = await this.clientRepository.findByClientId(clientId);
    if (!client) return null;

    const snapshot: CachedRegisteredClientDTO = {
      id: client.getId(),
      clientId: client.getClientId().getValue(),
      clientName: client.getClientName(),
      clientType: client.getClientType(),
      allowedOrigins: client.getAllowedOrigins().map((o) => o.getValue()),
      redirectUris: client.getRedirectUris(),
      allowedGrantTypes: client.getAllowedGrantTypes(),
      scopes: client.getScopes(),
      isActive: client.isActive(),
    };
    await this.cacheProvider.set(cacheKey, snapshot, this.defaultTtlSeconds);
    return snapshot;
  }

  private parseClientId(rawClientId: unknown): { ok: true; clientId: ClientId } | { ok: false; result: ClientValidationResultDTO } {
    if (!rawClientId || typeof rawClientId !== 'string' || rawClientId.trim().length === 0) {
      return {
        ok: false,
        result: {
          authorized: false,
          clientId: '',
          errorCode: 'missing_client_id',
          message:
            'Client ID is required via header "x-client-id", query parameter "client_id", or body "clientId".',
        },
      };
    }
    try {
      return { ok: true, clientId: ClientId.create(rawClientId) };
    } catch (err: unknown) {
      return {
        ok: false,
        result: {
          authorized: false,
          clientId: rawClientId,
          errorCode: 'invalid_client_id',
          message: err instanceof DomainValidationError ? err.message : 'Invalid client_id format',
        },
      };
    }
  }

  public async execute(query: ValidateClientOriginQuery): Promise<ClientValidationResultDTO> {
    const parsed = this.parseClientId(query.clientId);
    if (!parsed.ok) return parsed.result;

    const clientSnapshot = await this.resolveClientSnapshot(parsed.clientId);
    if (!clientSnapshot) {
      return {
        authorized: false,
        clientId: parsed.clientId.getValue(),
        errorCode: 'client_not_found',
        message: `Client application "${parsed.clientId.getValue()}" was not found in registered_clients.`,
      };
    }

    if (!clientSnapshot.isActive) {
      return {
        authorized: false,
        clientId: clientSnapshot.clientId,
        clientType: clientSnapshot.clientType,
        errorCode: 'client_deactivated',
        message: `Client application "${clientSnapshot.clientId}" is currently deactivated.`,
      };
    }

    // 4. Evaluación de origen si se proporciona en la solicitud (CORS / Redirect URI)
    if (query.origin) {
      let isOriginAuthorized = false;
      try {
        const requestedOrigin = OriginDomain.create(query.origin);
        isOriginAuthorized = clientSnapshot.allowedOrigins.some((allowedRaw) =>
          OriginDomain.create(allowedRaw).equals(requestedOrigin)
        );
      } catch {
        isOriginAuthorized = false;
      }

      if (!isOriginAuthorized) {
        return {
          authorized: false,
          clientId: clientSnapshot.clientId,
          clientType: clientSnapshot.clientType,
          errorCode: 'unauthorized_client_origin',
          message: `Origin ${query.origin} is not authorized for client ${clientSnapshot.clientId}.`,
        };
      }
    }

    return {
      authorized: true,
      clientId: clientSnapshot.clientId,
      clientName: clientSnapshot.clientName,
      clientType: clientSnapshot.clientType,
      allowedOrigins: [...clientSnapshot.allowedOrigins],
      redirectUris: [...clientSnapshot.redirectUris],
      allowedGrantTypes: [...clientSnapshot.allowedGrantTypes],
      scopes: [...clientSnapshot.scopes],
    };
  }
}

