import { WebAuthnCredentialRepositoryPort } from '../../../domain/ports/repositories/webauthn_credential_repository_port';
import { TenantId } from '../../../domain/value_objects/tenant_id/value';
import { PasskeySummaryDTO, toPasskeySummaryDTO } from '../../dtos/passkey/dto';

export class ListPasskeysQueryHandler {
  constructor(private readonly credentialRepository: WebAuthnCredentialRepositoryPort) {}

  public async execute(userId: string, tenantIdRaw: string): Promise<PasskeySummaryDTO[]> {
    const tenantId = TenantId.create(tenantIdRaw);
    const items = await this.credentialRepository.findByUserAndTenant(userId, tenantId);
    return items.map(toPasskeySummaryDTO);
  }
}
