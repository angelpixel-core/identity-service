import { WebAuthnCredentialRepositoryPort } from '@identity/domain/ports/repositories/webauthn_credential_repository_port';
import { TenantPolicy } from '@identity/domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '@identity/domain/ports/repositories/tenant_policy_repository_port';
import { Email } from '@identity/domain/value_objects/email/value';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { CacheProviderPort } from '@identity/application/ports/cache/cache_provider_port';
import { WebAuthnVerifierPort } from '@identity/application/ports/security/webauthn_verifier_port';
import { UserRepositoryPort } from '@identity/domain/ports/repositories/user_repository_port';
import { ResolveClientTenantContextQueryHandler } from '@identity/application/slices/clients/queries/resolve_client_tenant_context/handler';
import {
  WEBAUTHN_CHALLENGE_TTL_SECONDS,
  resolveWebAuthnRelyingParty,
} from '@identity/application/slices/passkeys/dtos/dto';
import { BeginPasskeyAuthenticationCommand } from './command';

export type { BeginPasskeyAuthenticationCommand } from './command';

interface StoredAuthChallenge {
  readonly challenge: string;
  readonly rpID: string;
  readonly expectedOrigins: string[];
  readonly clientId?: string;
}

function authChallengeKey(tenantId: string, challenge: string): string {
  return `webauthn_auth:${tenantId}:${challenge}`;
}

export class BeginPasskeyAuthenticationCommandHandler {
  constructor(
    private readonly credentialRepository: WebAuthnCredentialRepositoryPort,
    private readonly userRepository: UserRepositoryPort,
    private readonly policyRepository: TenantPolicyRepositoryPort,
    private readonly verifier: WebAuthnVerifierPort,
    private readonly cacheProvider: CacheProviderPort,
    private readonly resolveContextHandler?: ResolveClientTenantContextQueryHandler
  ) {}

  public async execute(
    cmd: BeginPasskeyAuthenticationCommand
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

    let allowCredentialIds: string[] = [];
    if (cmd.email && cmd.email.trim()) {
      const user = await this.userRepository.findByEmail(Email.create(cmd.email), tenantId);
      if (user) {
        const creds = await this.credentialRepository.findByUserAndTenant(user.getId(), tenantId);
        allowCredentialIds = creds.map((c) => c.getCredentialId());
      }
    }

    if (!this.verifier.generateAuthenticationOptions) {
      throw new Error('WebAuthnVerifierPort.generateAuthenticationOptions is not configured');
    }

    const options = await this.verifier.generateAuthenticationOptions({
      rpID,
      allowCredentialIds,
    });

    const stored: StoredAuthChallenge = {
      challenge: options.challenge,
      rpID,
      expectedOrigins,
      clientId: cmd.clientId,
    };

    await this.cacheProvider.set(
      authChallengeKey(tenantId.getValue(), options.challenge),
      stored,
      WEBAUTHN_CHALLENGE_TTL_SECONDS
    );

    return options;
  }
}
