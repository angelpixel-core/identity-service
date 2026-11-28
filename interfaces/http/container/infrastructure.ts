import type { Express } from 'express';
import type { DynamicPostgresPoolManager } from '../../../src/contexts/identity/infrastructure/persistence/database/dynamic_postgres_pool_manager';
import { InMemoryMetricsAdapter } from '../../../src/contexts/shared/domain/telemetry/in_memory_metrics_adapter';
import { OpenTelemetryMetricsAdapter } from '../../../src/contexts/shared/infrastructure/telemetry/opentelemetry_metrics_adapter';
import { InMemorySecurityAuditLogger } from '../../../src/contexts/identity/infrastructure/logging/memory_security_audit_logger';
import { ConsoleSecurityAuditLogger } from '../../../src/contexts/identity/infrastructure/logging/console_security_audit_logger';
import { MemoryCacheAdapter } from '../../../src/contexts/identity/infrastructure/cache/memory_cache_adapter';
import { BcryptAdapter } from '../../../src/contexts/identity/infrastructure/security/bcrypt_adapter';
import { JwtTokenAdapter } from '../../../src/contexts/identity/infrastructure/security/jwt_adapter';
import { AesGcmSecretCipher } from '../../../src/contexts/identity/infrastructure/security/aes_gcm_secret_cipher';
import { PostgresUserRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/user/repository';
import { InMemoryUserRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/user/in_memory_user_repository';
import { PostgresClientApplicationRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/client_application/postgres_client_repository';
import { InMemoryClientApplicationRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/client_application/in_memory_client_repository';
import { PostgresClientTenantBindingRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/client_tenant_binding/postgres_client_tenant_binding_repository';
import { InMemoryClientTenantBindingRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/client_tenant_binding/in_memory_client_tenant_binding_repository';
import { PostgresTenantPolicyRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/tenant_policy/postgres_tenant_policy_repository';
import { InMemoryTenantPolicyRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/tenant_policy/in_memory_tenant_policy_repository';
import { PostgresWebAuthnCredentialRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/webauthn/postgres_webauthn_credential_repository';
import { InMemoryWebAuthnCredentialRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/webauthn/in_memory_webauthn_credential_repository';
import { PostgresUserKycVerificationRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/kyc/postgres_user_kyc_verification_repository';
import { InMemoryUserKycVerificationRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/kyc/in_memory_user_kyc_verification_repository';
import { PostgresFederatedIdentityRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/federated_identity/postgres_federated_identity_repository';
import { InMemoryFederatedIdentityRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/federated_identity/in_memory_federated_identity_repository';
import { PostgresTenantFederatedProviderRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/tenant_federated_provider/postgres_repository';
import { InMemoryTenantFederatedProviderRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/tenant_federated_provider/in_memory_repository';
import { InMemoryAuthorizationCodeRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/authorization_code/in_memory_repository';
import { InMemoryRefreshSessionRepository } from '../../../src/contexts/identity/infrastructure/persistence/repositories/refresh_session/in_memory_repository';
import { RefreshSession } from '../../../src/contexts/identity/domain/entities/refresh_session/aggregate';
import type { RefreshSessionRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/refresh_session_repository_port';
import { TenantAwareTransactionRunner } from '../../../src/contexts/identity/infrastructure/persistence/database/tenant_aware_transaction_runner';
import { SimpleWebAuthnVerifierAdapter } from '../../../src/contexts/identity/infrastructure/security/simplewebauthn_verifier_adapter';
import { DeterministicKycAdapter } from '../../../src/contexts/identity/infrastructure/kyc/deterministic_kyc_adapter';
import { KycClaimsResolver } from '../../../src/contexts/identity/application/services/kyc_claims_resolver';
import { FederationStateManager } from '../../../src/contexts/identity/infrastructure/federation/federation_state_manager';
import { createDevFederationHttpClient } from '../../../src/contexts/identity/infrastructure/federation/dev_federation_http_client';
import { GoogleOidcAdapter } from '../../../src/contexts/identity/infrastructure/federation/google_oidc_adapter';
import { MicrosoftEntraAdapter } from '../../../src/contexts/identity/infrastructure/federation/microsoft_entra_adapter';
import { TenantFederatedProviderResolver } from '../../../src/contexts/identity/application/services/tenant_federated_provider_resolver';
import {
  attachSecretWatcherListeners,
  resolveAsymmetricKeyProvider,
  resolveDatabaseRuntime,
  resolveSecretWatcher,
} from './secrets_wiring';
import type { ClientTenantBindingRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/client_tenant_binding_repository_port';
import type { TenantPolicyRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/tenant_policy_repository_port';
import type { WebAuthnCredentialRepositoryPort } from '../../../src/contexts/identity/domain/ports/repositories/webauthn_credential_repository_port';
import type { AppDependencies, InfrastructureContainer } from './types';

function resolveRepository<T>(
  provided: T | undefined,
  getPool: () => DynamicPostgresPoolManager | null,
  createPostgres: (pool: DynamicPostgresPoolManager) => T,
  createInMemory: () => T
): T {
  if (provided) return provided;
  const activePool = getPool();
  if (activePool && process.env.NODE_ENV !== 'test') {
    return createPostgres(activePool);
  }
  return createInMemory();
}

function buildRefreshSessionRepository(deps?: AppDependencies): RefreshSessionRepositoryPort {
  if (deps?.refreshSessionRepository) {
    return deps.refreshSessionRepository;
  }
  const repo = new InMemoryRefreshSessionRepository();
  if (process.env.NODE_ENV !== 'production') {
    const { session: devSession } = RefreshSession.create({
      familyId: 'fam-portal-web-dev',
      userId: 'usr_01J00000000000000000000001',
      tenantId: 'acme-corp',
      clientId: 'portal-web',
      plainToken: 'seed_refresh_token_portal_web_dev_2026',
    });
    void repo.save(devSession);
  }
  return repo;
}

function warnMissingFederationEnv(): void {
  if (process.env.NODE_ENV === 'test') return;
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    console.warn(
      '[Federation] GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET not set — Google OIDC running in local dev emulator mode (mock-google-client-id).'
    );
  }
  if (!process.env.MICROSOFT_CLIENT_ID || !process.env.MICROSOFT_CLIENT_SECRET) {
    console.warn(
      '[Federation] MICROSOFT_CLIENT_ID/MICROSOFT_CLIENT_SECRET not set — Microsoft Entra ID running in local dev emulator mode (mock-msft-client-id).'
    );
  }
}

export function detectTestEnvironment(): boolean {
  return (
    process.env.NODE_ENV === 'test' ||
    (Boolean(process.env.JEST_WORKER_ID) && process.env.NODE_ENV !== 'production')
  );
}

export function createInfrastructureContainer(
  app: Express,
  deps?: AppDependencies
): InfrastructureContainer {
  const isTestEnv = detectTestEnvironment();
  const metricsAdapter =
    deps?.metricsAdapter ??
    (isTestEnv && !process.env.FORCE_OPENTELEMETRY_METRICS
      ? new InMemoryMetricsAdapter()
      : new OpenTelemetryMetricsAdapter());
  const auditLogger =
    deps?.auditLogger ??
    (isTestEnv && !process.env.FORCE_CONSOLE_AUDIT_LOGS
      ? new InMemorySecurityAuditLogger()
      : new ConsoleSecurityAuditLogger());

  const secretWatcher = resolveSecretWatcher(deps, auditLogger);
  const { resolvedDbUrl, dbSslOptions, poolManager, getPool } = resolveDatabaseRuntime(
    app,
    deps,
    secretWatcher,
    isTestEnv
  );

  const userRepository = resolveRepository(
    deps?.userRepository,
    getPool,
    (pool) => new PostgresUserRepository(pool),
    () => new InMemoryUserRepository()
  );
  const clientRepository = resolveRepository(
    deps?.clientRepository,
    getPool,
    (pool) => new PostgresClientApplicationRepository(pool),
    () => new InMemoryClientApplicationRepository(true)
  );
  const clientTenantBindingRepository = resolveRepository<ClientTenantBindingRepositoryPort>(
    undefined,
    getPool,
    (pool) => new PostgresClientTenantBindingRepository(pool),
    () => new InMemoryClientTenantBindingRepository()
  );
  const tenantPolicyRepository = resolveRepository<TenantPolicyRepositoryPort>(
    undefined,
    getPool,
    (pool) => new PostgresTenantPolicyRepository(pool),
    () => new InMemoryTenantPolicyRepository()
  );
  const webAuthnCredentialRepository = resolveRepository<WebAuthnCredentialRepositoryPort>(
    undefined,
    getPool,
    (pool) => new PostgresWebAuthnCredentialRepository(pool),
    () => new InMemoryWebAuthnCredentialRepository()
  );
  const userKycRepository = resolveRepository(
    deps?.userKycRepository,
    getPool,
    (pool) => new PostgresUserKycVerificationRepository(pool),
    () => new InMemoryUserKycVerificationRepository()
  );
  const federatedIdentityRepository = resolveRepository(
    deps?.federatedIdentityRepository,
    getPool,
    (pool) => new PostgresFederatedIdentityRepository(pool),
    () => new InMemoryFederatedIdentityRepository()
  );
  const tenantFederatedProviderRepository = resolveRepository(
    deps?.tenantFederatedProviderRepository,
    getPool,
    (pool) => new PostgresTenantFederatedProviderRepository(pool),
    () => new InMemoryTenantFederatedProviderRepository()
  );

  const activePoolForTx = getPool();
  const transactionRunner =
    deps?.transactionRunner ??
    (activePoolForTx && process.env.NODE_ENV !== 'test'
      ? new TenantAwareTransactionRunner(activePoolForTx, console, undefined, undefined, metricsAdapter)
      : undefined);

  const asymmetricKeyProvider = resolveAsymmetricKeyProvider(deps, secretWatcher);
  attachSecretWatcherListeners({
    secretWatcher,
    auditLogger,
    getPool,
    resolvedDbUrl,
    asymmetricKeyProvider,
    enableSecretWatcher: deps?.enableSecretWatcher,
  });

  const jwtSecret = process.env.JWT_SECRET || 'default-jwt-secret-key-12345';
  const devFedHttpClient = createDevFederationHttpClient(asymmetricKeyProvider);
  const googleAdapter =
    deps?.googleOidcAdapter ?? new GoogleOidcAdapter({ httpClient: devFedHttpClient });
  const microsoftAdapter =
    deps?.microsoftEntraAdapter ?? new MicrosoftEntraAdapter({ httpClient: devFedHttpClient });
  const federationProviders = [googleAdapter, microsoftAdapter];
  warnMissingFederationEnv();

  const secretCipher = deps?.secretCipher ?? new AesGcmSecretCipher();
  const tenantFederatedProviderResolver =
    deps?.tenantFederatedProviderResolver ??
    new TenantFederatedProviderResolver(tenantFederatedProviderRepository, secretCipher, federationProviders);

  return {
    isTestEnv,
    metricsAdapter,
    auditLogger,
    secretWatcher,
    resolvedDbUrl,
    dbSslOptions,
    poolManager,
    getPool,
    userRepository,
    clientRepository,
    clientTenantBindingRepository,
    tenantPolicyRepository,
    webAuthnCredentialRepository,
    webAuthnVerifier: deps?.webAuthnVerifier ?? new SimpleWebAuthnVerifierAdapter(),
    userKycRepository,
    kycVerificationPort: deps?.kycVerificationPort ?? new DeterministicKycAdapter(),
    kycClaimsResolver: new KycClaimsResolver(userKycRepository, tenantPolicyRepository),
    authCodeRepository: deps?.authCodeRepository ?? new InMemoryAuthorizationCodeRepository(),
    refreshSessionRepository: buildRefreshSessionRepository(deps),
    federatedIdentityRepository,
    tenantFederatedProviderRepository,
    secretCipher,
    transactionRunner,
    hashProvider: deps?.hashProvider ?? new BcryptAdapter(6),
    tokenProvider: deps?.tokenProvider ?? new JwtTokenAdapter(jwtSecret, '1h'),
    asymmetricKeyProvider,
    cacheProvider: deps?.cacheProvider ?? new MemoryCacheAdapter(),
    cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS) || 300,
    federationStateManager: deps?.federationStateManager ?? new FederationStateManager(),
    googleAdapter,
    microsoftAdapter,
    federationProviders,
    tenantFederatedProviderResolver,
  };
}
