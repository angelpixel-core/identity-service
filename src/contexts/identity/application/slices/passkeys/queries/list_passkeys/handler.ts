import { WebAuthnCredentialRepositoryPort } from '@identity/domain/ports/repositories/webauthn_credential_repository_port';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { PasskeySummaryDTO, toPasskeySummaryDTO } from '@identity/application/slices/passkeys/dtos/dto';
import { ListPasskeysQuery } from './query';

export type { ListPasskeysQuery } from './query';

export class ListPasskeysQueryHandler {
  constructor(private readonly credentialRepository: WebAuthnCredentialRepositoryPort) {}

  public async execute(
    queryOrUserId: string | ListPasskeysQuery,
    tenantIdRaw?: string
  ): Promise<PasskeySummaryDTO[]> {
    const userId = typeof queryOrUserId === 'string' ? queryOrUserId : queryOrUserId.userId;
    const resolvedTenant = typeof queryOrUserId === 'string' ? tenantIdRaw! : queryOrUserId.tenantId;

    const tenantId = TenantId.create(resolvedTenant);
    const items = await this.credentialRepository.findByUserAndTenant(userId, tenantId);
    return items.map(toPasskeySummaryDTO);
  }
}
