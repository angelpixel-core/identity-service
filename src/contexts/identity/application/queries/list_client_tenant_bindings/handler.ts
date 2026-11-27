import { ClientTenantBindingRepositoryPort } from '../../../domain/ports/repositories/client_tenant_binding_repository_port';
import { ClientId } from '../../../domain/value_objects/client_id/value';
import {
  ClientTenantBindingDTO,
  toClientTenantBindingDTO,
} from '../../commands/manage_client_tenant_binding/handler';

export interface ListClientTenantBindingsQuery {
  readonly clientId: string;
  readonly callerTenantId: string;
  readonly isRootOperator: boolean;
}

/**
 * Query Handler: ListClientTenantBindings (US-29)
 * Lista las vinculaciones Client <-> Tenant / Custom Domain visibles para el solicitante.
 */
export class ListClientTenantBindingsQueryHandler {
  constructor(private readonly bindingRepository: ClientTenantBindingRepositoryPort) {}

  public async execute(query: ListClientTenantBindingsQuery): Promise<ClientTenantBindingDTO[]> {
    const clientId = ClientId.create(query.clientId);
    const all = await this.bindingRepository.findByClientId(clientId);
    const visible = query.isRootOperator
      ? all
      : all.filter((b) => b.getTenantId().getValue() === query.callerTenantId);

    return visible.map((b) => toClientTenantBindingDTO(b));
  }
}
