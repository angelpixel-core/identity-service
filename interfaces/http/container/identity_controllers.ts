import { RegisterUserCommandHandler } from '../../../src/contexts/identity/application/slices/auth_users/commands/register_user/handler';
import { LoginUserCommandHandler } from '../../../src/contexts/identity/application/slices/auth_users/commands/login_user/handler';
import { UpdateUserProfileCommandHandler } from '../../../src/contexts/identity/application/slices/auth_users/commands/update_user_profile/handler';
import { DeleteUserCommandHandler } from '../../../src/contexts/identity/application/slices/auth_users/commands/delete_user/handler';
import { GetUserProfileQueryHandler } from '../../../src/contexts/identity/application/slices/auth_users/queries/get_user_profile/handler';
import { ResolveClientTenantContextQueryHandler } from '../../../src/contexts/identity/application/slices/clients/queries/resolve_client_tenant_context/handler';
import { CompositeTenantFederatedProvidersAdapter } from '../../../src/contexts/identity/application/ports/federation/tenant_federated_providers_port';
import { GetPublicAuthConfigQueryHandler } from '../../../src/contexts/identity/application/slices/auth_users/queries/get_public_auth_config/handler';
import { GenerateFederatedLoginUrlQueryHandler } from '../../../src/contexts/identity/application/slices/federation/queries/generate_federated_login_url/handler';
import { ProcessFederatedCallbackCommandHandler } from '../../../src/contexts/identity/application/slices/federation/commands/process_federated_callback/handler';
import { LinkOrProvisionFederatedUserCommandHandler } from '../../../src/contexts/identity/application/slices/federation/commands/link_or_provision_federated_user/handler';
import { ListTenantFederatedProvidersQueryHandler } from '../../../src/contexts/identity/application/slices/federation/queries/list_tenant_federated_providers/handler';
import { RegisterTenantFederatedProviderCommandHandler } from '../../../src/contexts/identity/application/slices/federation/commands/register_tenant_federated_provider/handler';
import { RemoveTenantFederatedProviderCommandHandler } from '../../../src/contexts/identity/application/slices/federation/commands/remove_tenant_federated_provider/handler';
import { GetTenantPolicyQueryHandler } from '../../../src/contexts/identity/application/slices/tenants/queries/get_tenant_policy/handler';
import { UpsertTenantPolicyCommandHandler } from '../../../src/contexts/identity/application/slices/tenants/commands/upsert_tenant_policy/handler';
import { BeginPasskeyRegistrationCommandHandler } from '../../../src/contexts/identity/application/slices/passkeys/commands/begin_passkey_registration/handler';
import { VerifyPasskeyRegistrationCommandHandler } from '../../../src/contexts/identity/application/slices/passkeys/commands/verify_passkey_registration/handler';
import { ListPasskeysQueryHandler } from '../../../src/contexts/identity/application/slices/passkeys/queries/list_passkeys/handler';
import { RevokePasskeyCommandHandler } from '../../../src/contexts/identity/application/slices/passkeys/commands/revoke_passkey/handler';
import { BeginPasskeyAuthenticationCommandHandler } from '../../../src/contexts/identity/application/slices/passkeys/commands/begin_passkey_authentication/handler';
import { VerifyPasskeyAuthenticationCommandHandler } from '../../../src/contexts/identity/application/slices/passkeys/commands/verify_passkey_authentication/handler';
import { StartKycVerificationCommandHandler } from '../../../src/contexts/identity/application/slices/kyc/commands/start_kyc_verification/handler';
import { ProcessKycWebhookCommandHandler } from '../../../src/contexts/identity/application/slices/kyc/commands/process_kyc_webhook/handler';
import { GetKycStatusQueryHandler } from '../../../src/contexts/identity/application/slices/kyc/queries/get_kyc_status/handler';
import { AuthController } from '../rest/v1/identity/auth.controller';
import { UserController } from '../rest/v1/identity/user.controller';
import { PasskeyController } from '../rest/v1/identity/passkey.controller';
import { KycController } from '../rest/v1/identity/kyc.controller';
import { FederationController } from '../rest/v1/federation/federation.controller';
import { TenantFederationController } from '../rest/v1/tenants/tenant_federation.controller';
import { TenantPolicyController } from '../rest/v1/tenants/tenant_policy.controller';
import type { AppDependencies, InfrastructureContainer } from './types';

function buildPasskeyAndKycControllers(
  infra: InfrastructureContainer,
  resolveClientTenantContextHandler: ResolveClientTenantContextQueryHandler,
  deps?: AppDependencies
): { passkeyController: PasskeyController; kycController: KycController } {
  const passkeyController = new PasskeyController(
    new BeginPasskeyRegistrationCommandHandler(
      infra.webAuthnCredentialRepository,
      infra.tenantPolicyRepository,
      infra.webAuthnVerifier,
      infra.cacheProvider,
      resolveClientTenantContextHandler
    ),
    new VerifyPasskeyRegistrationCommandHandler(
      infra.webAuthnCredentialRepository,
      infra.tenantPolicyRepository,
      infra.webAuthnVerifier,
      infra.cacheProvider,
      infra.auditLogger
    ),
    new ListPasskeysQueryHandler(infra.webAuthnCredentialRepository),
    new RevokePasskeyCommandHandler(infra.webAuthnCredentialRepository, infra.auditLogger),
    new BeginPasskeyAuthenticationCommandHandler(
      infra.webAuthnCredentialRepository,
      infra.userRepository,
      infra.tenantPolicyRepository,
      infra.webAuthnVerifier,
      infra.cacheProvider,
      resolveClientTenantContextHandler
    ),
    new VerifyPasskeyAuthenticationCommandHandler(
      infra.webAuthnCredentialRepository,
      infra.userRepository,
      infra.tenantPolicyRepository,
      infra.webAuthnVerifier,
      infra.cacheProvider,
      infra.tokenProvider,
      infra.refreshSessionRepository,
      infra.auditLogger,
      infra.kycClaimsResolver
    )
  );

  const kycWebhookSecret = deps?.kycWebhookSecret ?? process.env.KYC_WEBHOOK_SECRET;
  const kycController = new KycController(
    new StartKycVerificationCommandHandler(
      infra.userKycRepository,
      infra.kycVerificationPort,
      infra.tenantPolicyRepository,
      infra.auditLogger
    ),
    new ProcessKycWebhookCommandHandler(infra.userKycRepository, kycWebhookSecret, infra.auditLogger),
    new GetKycStatusQueryHandler(infra.userKycRepository, infra.tenantPolicyRepository)
  );

  return { passkeyController, kycController };
}

export function buildIdentityControllers(
  infra: InfrastructureContainer,
  deps?: AppDependencies
) {
  const resolveClientTenantContextHandler = new ResolveClientTenantContextQueryHandler(
    infra.clientTenantBindingRepository,
    infra.clientRepository,
    infra.auditLogger
  );

  const registerUserHandler = new RegisterUserCommandHandler(
    infra.userRepository,
    infra.hashProvider,
    infra.tokenProvider,
    infra.tenantPolicyRepository,
    infra.kycClaimsResolver
  );
  const loginUserHandler = new LoginUserCommandHandler(
    infra.userRepository,
    infra.hashProvider,
    infra.tokenProvider,
    infra.tenantPolicyRepository,
    infra.auditLogger,
    infra.kycClaimsResolver
  );
  const getProfileHandler = new GetUserProfileQueryHandler(
    infra.userRepository,
    infra.cacheProvider,
    infra.cacheTtlSeconds
  );
  const updateUserProfileHandler = new UpdateUserProfileCommandHandler(
    infra.userRepository,
    infra.cacheProvider
  );
  const deleteUserHandler = new DeleteUserCommandHandler(
    infra.userRepository,
    infra.cacheProvider
  );

  const federatedProvidersPort = new CompositeTenantFederatedProvidersAdapter(
    infra.federationProviders,
    infra.tenantFederatedProviderRepository
  );
  const getPublicAuthConfigHandler = new GetPublicAuthConfigQueryHandler(
    resolveClientTenantContextHandler,
    infra.tenantPolicyRepository,
    federatedProvidersPort,
    infra.cacheProvider
  );

  const linkOrProvisionFederatedUserHandler = new LinkOrProvisionFederatedUserCommandHandler(
    infra.userRepository,
    infra.federatedIdentityRepository,
    infra.tokenProvider,
    infra.refreshSessionRepository,
    infra.auditLogger,
    infra.kycClaimsResolver
  );

  const federationController = new FederationController(
    new GenerateFederatedLoginUrlQueryHandler(
      infra.federationProviders,
      infra.federationStateManager,
      infra.tenantFederatedProviderResolver
    ),
    new ProcessFederatedCallbackCommandHandler(
      infra.federationProviders,
      infra.federationStateManager,
      infra.auditLogger,
      infra.tenantFederatedProviderResolver
    ),
    linkOrProvisionFederatedUserHandler
  );

  const tenantFederationController = new TenantFederationController(
    new ListTenantFederatedProvidersQueryHandler(infra.tenantFederatedProviderRepository),
    new RegisterTenantFederatedProviderCommandHandler(
      infra.tenantFederatedProviderRepository,
      infra.secretCipher,
      infra.auditLogger,
      infra.cacheProvider
    ),
    new RemoveTenantFederatedProviderCommandHandler(
      infra.tenantFederatedProviderRepository,
      infra.auditLogger,
      infra.cacheProvider
    )
  );

  const tenantPolicyController = new TenantPolicyController(
    new GetTenantPolicyQueryHandler(infra.tenantPolicyRepository),
    new UpsertTenantPolicyCommandHandler(
      infra.tenantPolicyRepository,
      infra.auditLogger,
      infra.cacheProvider
    )
  );

  const { passkeyController, kycController } = buildPasskeyAndKycControllers(
    infra,
    resolveClientTenantContextHandler,
    deps
  );

  return {
    resolveClientTenantContextHandler,
    linkOrProvisionFederatedUserHandler,
    authController: new AuthController(
      registerUserHandler,
      getProfileHandler,
      loginUserHandler,
      getPublicAuthConfigHandler
    ),
    userController: new UserController(getProfileHandler, updateUserProfileHandler, deleteUserHandler),
    passkeyController,
    kycController,
    federationController,
    tenantFederationController,
    tenantPolicyController,
  };
}
