import { TenantPolicy } from '../../../domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '../../../domain/ports/repositories/tenant_policy_repository_port';
import { WebAuthnCredentialRepositoryPort } from '../../../domain/ports/repositories/webauthn_credential_repository_port';
import { TenantId } from '../../../domain/value_objects/tenant_id/value';
import { OAuth2AuthenticationError } from '../../../domain/exceptions/oauth2/error';
import { CacheProviderPort } from '../../ports/cache/cache_provider_port';
import { WebAuthnVerifierPort } from '../../ports/security/webauthn_verifier_port';
import { ResolveClientTenantContextQueryHandler } from '../../slices/clients/queries/resolve_client_tenant_context/handler';
import {
  WEBAUTHN_CHALLENGE_TTL_SECONDS,
  resolveWebAuthnRelyingParty,
} from '../../dtos/passkey/dto';

interface StoredRegistrationChallenge {
  readonly challenge: string;
  readonly rpID: string;
  readonly expectedOrigins: string[];
  readonly clientId?: string;
}

function challengeCacheKey(tenantId: string, userId: string): string {
  return `webauthn_reg:${tenantId}:${userId}`;
}

export interface BeginPasskeyRegistrationCommand {
  readonly userId: string;
  readonly email: string;
  readonly tenantId: string;
  readonly clientId?: string;
  readonly origin?: string;
  readonly ip?: string;
}

export class BeginPasskeyRegistrationCommandHandler {
  constructor(
    private readonly credentialRepository: WebAuthnCredentialRepositoryPort,
    private readonly policyRepository: TenantPolicyRepositoryPort,
    private readonly verifier: WebAuthnVerifierPort,
    private readonly cacheProvider: CacheProviderPort,
    private readonly resolveContextHandler?: ResolveClientTenantContextQueryHandler
  ) {}

  public async execute(
    cmd: BeginPasskeyRegistrationCommand
  ): Promise<Record<string, unknown> & { challenge: string }> {
    const tenantId = TenantId.create(cmd.tenantId);
    const persistedPolicy = await this.policyRepository.findByTenantId(tenantId);
    const policy = persistedPolicy ?? TenantPolicy.defaultFor(tenantId);

    if (!policy.getAllowedAuthMethods().passkeys) {
      throw new OAuth2AuthenticationError(
        'auth_method_disabled_for_tenant',
        `Passkeys are disabled for tenant "${tenantId.getValue()}"`,
        403
      );
    }

    const { rpID, expectedOrigins } = await resolveWebAuthnRelyingParty({
      tenantId: tenantId.getValue(),
      clientId: cmd.clientId,
      origin: cmd.origin,
      ip: cmd.ip,
      resolveContextHandler: this.resolveContextHandler,
    });

    const existing = await this.credentialRepository.findByUserAndTenant(cmd.userId, tenantId);
    const options = await this.verifier.generateRegistrationOptions({
      rpName: `Identity Service (${tenantId.getValue()})`,
      rpID,
      userId: cmd.userId,
      userName: cmd.email,
      excludeCredentialIds: existing.map((c) => c.getCredentialId()),
    });

    const payload: StoredRegistrationChallenge = {
      challenge: options.challenge,
      rpID,
      expectedOrigins,
      clientId: cmd.clientId,
    };

    await this.cacheProvider.set(
      challengeCacheKey(tenantId.getValue(), cmd.userId),
      payload,
      WEBAUTHN_CHALLENGE_TTL_SECONDS
    );

    return options;
  }
}
