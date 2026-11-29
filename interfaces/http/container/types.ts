import type { RequestHandler } from 'express';
import type {
  DynamicPostgresPoolManager,
  PostgresSslOptions,
} from '../../../src/contexts/identity/infrastructure/persistence/database/dynamic_postgres_pool_manager';
import type { SecretWatcherService } from '../../../src/contexts/identity/infrastructure/security/secret_watcher_service';
import type { UserRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/user_repository_port';
import type { ClientApplicationRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/client_application_repository_port';
import type { ClientTenantBindingRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/client_tenant_binding_repository_port';
import type { TenantPolicyRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/tenant_policy_repository_port';
import type { WebAuthnCredentialRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/webauthn_credential_repository_port';
import type { UserKycVerificationRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/user_kyc_verification_repository_port';
import type { AuthorizationCodeRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/authorization_code_repository_port';
import type { RefreshSessionRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/refresh_session_repository_port';
import type { FederatedIdentityRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/federated_identity_repository_port';
import type { TenantFederatedProviderRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/tenant_federated_provider_repository_port';
import type { HashProviderPort } from '../../../src/contexts/identity/application/ports/security/hash_provider_port';
import type { TokenProviderPort } from '../../../src/contexts/identity/application/ports/security/token_provider_port';
import type { SecurityAuditLoggerPort } from '../../../src/contexts/identity/application/ports/security/audit_logger_port';
import type { WebAuthnVerifierPort } from '../../../src/contexts/identity/application/ports/security/webauthn_verifier_port';
import type { KycVerificationPort } from '../../../src/contexts/identity/application/ports/kyc/kyc_verification_port';
import type { CacheProviderPort } from '../../../src/contexts/identity/application/ports/cache/cache_provider_port';
import type { TenantTransactionRunnerPort } from '../../../src/contexts/identity/application/ports/database/tenant_transaction_runner_port';
import type { AsymmetricKeyProviderPort } from '../../../src/contexts/identity/domain/ports/crypto/asymmetric_key_provider_port';
import type { SecretCipherPort } from '../../../src/contexts/identity/domain/ports/security/secret_cipher_port';
import type { ExternalIdentityProviderPort } from '../../../src/contexts/identity/domain/ports/federation/external_identity_provider_port';
import type { FederationStateManager } from '../../../src/contexts/identity/infrastructure/federation/federation_state_manager';
import type { TenantFederatedProviderResolver } from '../../../src/contexts/identity/application/slices/federation/services/tenant_federated_provider_resolver';
import type { KycClaimsResolver } from '../../../src/contexts/identity/application/slices/kyc/services/kyc_claims_resolver';
import type { LinkOrProvisionFederatedUserCommandHandler } from '../../../src/contexts/identity/application/slices/federation/commands/link_or_provision_federated_user/handler';
import type { ValidateClientOriginQueryHandler } from '../../../src/contexts/identity/application/slices/clients/queries/validate_client_origin/handler';
import type { MetricsPort } from '../../../src/contexts/shared/domain/telemetry/metrics_port';
import type { HealthCheckPort } from '../../../src/contexts/shared/domain/health/health_check_port';
import type { AuthController } from '../rest/v1/identity/auth.controller';
import type { UserController } from '../rest/v1/identity/user.controller';
import type { PasskeyController } from '../rest/v1/identity/passkey.controller';
import type { KycController } from '../rest/v1/identity/kyc.controller';
import type { OAuth2ClientController } from '../rest/v1/oauth2/client.controller';
import type { ClientBindingsController } from '../rest/v1/oauth2/client_bindings.controller';
import type { OAuth2AuthorizeController } from '../rest/v1/oauth2/authorize.controller';
import type { OAuth2TokenController } from '../rest/v1/oauth2/token.controller';
import type { OAuth2SessionController } from '../rest/v1/oauth2/session.controller';
import type { DiscoveryController } from '../rest/v1/oidc/discovery.controller';
import type { FederationController } from '../rest/v1/federation/federation.controller';
import type { TenantFederationController } from '../rest/v1/tenants/tenant_federation.controller';
import type { TenantPolicyController } from '../rest/v1/tenants/tenant_policy.controller';
import type { SecretsController } from '../rest/v1/secrets/secrets.controller';
import type { AuditController } from '../rest/v1/audit/audit.controller';
import type { PlatformController } from '../rest/v1/platform/platform.controller';
import type { HealthController } from '../rest/v1/health/health.controller';
import type { MetricsController } from '../rest/v1/health/metrics.controller';
import type { OpsController } from '../rest/v1/ops/ops.controller';

export interface AppDependencies {
  userRepository?: UserRepositoryPort;
  clientRepository?: ClientApplicationRepositoryPort;
  authCodeRepository?: AuthorizationCodeRepositoryPort;
  refreshSessionRepository?: RefreshSessionRepositoryPort;
  hashProvider?: HashProviderPort;
  tokenProvider?: TokenProviderPort;
  asymmetricKeyProvider?: AsymmetricKeyProviderPort;
  cacheProvider?: CacheProviderPort;
  transactionRunner?: TenantTransactionRunnerPort;
  auditLogger?: SecurityAuditLoggerPort;
  federatedIdentityRepository?: FederatedIdentityRepositoryPort;
  tenantFederatedProviderRepository?: TenantFederatedProviderRepositoryPort;
  tenantFederatedProviderResolver?: TenantFederatedProviderResolver;
  secretCipher?: SecretCipherPort;
  googleOidcAdapter?: ExternalIdentityProviderPort;
  microsoftEntraAdapter?: ExternalIdentityProviderPort;
  federationStateManager?: FederationStateManager;
  dbHealthCheck?: () => Promise<boolean>;
  cacheHealthCheck?: () => Promise<boolean>;
  poolManager?: DynamicPostgresPoolManager;
  secretWatcher?: SecretWatcherService;
  secretsMountPath?: string;
  enableSecretWatcher?: boolean;
  sslOptions?: PostgresSslOptions;
  metricsAdapter?: MetricsPort;
  healthCheckPort?: HealthCheckPort;
  keyVaultHealthCheck?: () => Promise<boolean>;
  webAuthnVerifier?: WebAuthnVerifierPort;
  userKycRepository?: UserKycVerificationRepositoryPort;
  kycVerificationPort?: KycVerificationPort;
  kycWebhookSecret?: string;
}

export interface InfrastructureContainer {
  isTestEnv: boolean;
  metricsAdapter: MetricsPort;
  auditLogger: SecurityAuditLoggerPort;
  secretWatcher?: SecretWatcherService;
  resolvedDbUrl?: string;
  dbSslOptions: PostgresSslOptions;
  poolManager: DynamicPostgresPoolManager | null;
  getPool: () => DynamicPostgresPoolManager | null;
  userRepository: UserRepositoryPort;
  clientRepository: ClientApplicationRepositoryPort;
  clientTenantBindingRepository: ClientTenantBindingRepositoryPort;
  tenantPolicyRepository: TenantPolicyRepositoryPort;
  webAuthnCredentialRepository: WebAuthnCredentialRepositoryPort;
  webAuthnVerifier: WebAuthnVerifierPort;
  userKycRepository: UserKycVerificationRepositoryPort;
  kycVerificationPort: KycVerificationPort;
  kycClaimsResolver: KycClaimsResolver;
  authCodeRepository: AuthorizationCodeRepositoryPort;
  refreshSessionRepository: RefreshSessionRepositoryPort;
  federatedIdentityRepository: FederatedIdentityRepositoryPort;
  tenantFederatedProviderRepository: TenantFederatedProviderRepositoryPort;
  secretCipher: SecretCipherPort;
  transactionRunner?: TenantTransactionRunnerPort;
  hashProvider: HashProviderPort;
  tokenProvider: TokenProviderPort;
  asymmetricKeyProvider: AsymmetricKeyProviderPort;
  cacheProvider: CacheProviderPort;
  cacheTtlSeconds: number;
  federationStateManager: FederationStateManager;
  googleAdapter: ExternalIdentityProviderPort;
  microsoftAdapter: ExternalIdentityProviderPort;
  federationProviders: ExternalIdentityProviderPort[];
  tenantFederatedProviderResolver: TenantFederatedProviderResolver;
}

export interface HttpControllers {
  authController: AuthController;
  userController: UserController;
  passkeyController: PasskeyController;
  kycController: KycController;
  federationController: FederationController;
  tenantFederationController: TenantFederationController;
  tenantPolicyController: TenantPolicyController;
  discoveryController: DiscoveryController;
  oauth2ClientController: OAuth2ClientController;
  clientBindingsController: ClientBindingsController;
  authorizeController: OAuth2AuthorizeController;
  sessionController: OAuth2SessionController;
  oauth2TokenController: OAuth2TokenController;
  secretsController: SecretsController;
  auditController: AuditController;
  platformController: PlatformController;
  healthController: HealthController;
  metricsController: MetricsController;
  opsController: OpsController;
}

export interface HttpSecurityHandlers {
  authMiddleware: RequestHandler;
  crossTenantGuard: RequestHandler;
  requireRootAdmin: RequestHandler;
  validateClientOriginHandler: ValidateClientOriginQueryHandler;
}

export interface HttpContainer {
  infrastructure: InfrastructureContainer;
  controllers: HttpControllers;
  security: HttpSecurityHandlers;
  linkOrProvisionFederatedUserHandler: LinkOrProvisionFederatedUserCommandHandler;
}
