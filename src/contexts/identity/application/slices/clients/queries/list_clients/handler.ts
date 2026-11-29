import { ClientApplication } from '@identity/domain/entities/client_application/aggregate';
import { ClientApplicationRepositoryPort } from '@identity/domain/ports/repositories/client_application_repository_port';
import { ClientSafeViewDTO, toClientSafeViewDTO } from '@identity/application/slices/clients/commands/register_client/handler';

import type { ListClientsQuery } from './query';

export type { ListClientsQuery } from './query';

/**
 * Query Handler: ListClients (US-03 / US-28)
 * Lista clientes OAuth2/OIDC aplicando aislamiento por tenant cuando no es operador root.
 */
export class ListClientsQueryHandler {
  constructor(private readonly clientRepository: ClientApplicationRepositoryPort) {}

  public async execute(query: ListClientsQuery): Promise<ClientSafeViewDTO[]> {
    let clients: ClientApplication[] = [];

    if (
      !query.isRootOperator &&
      query.hasExplicitTenantHeader &&
      typeof this.clientRepository.findByTenantId === 'function'
    ) {
      clients = await this.clientRepository.findByTenantId(query.tenantId);
    } else if (typeof this.clientRepository.findAll === 'function') {
      clients = await this.clientRepository.findAll();
    }

    return clients.map((client) => toClientSafeViewDTO(client));
  }
}
