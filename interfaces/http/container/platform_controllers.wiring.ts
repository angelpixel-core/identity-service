import { ValidateClientOriginQueryHandler } from '../../../src/contexts/identity/application/slices/clients/queries/validate_client_origin/handler';
import { ListClientsQueryHandler } from '../../../src/contexts/identity/application/slices/clients/queries/list_clients/handler';
import { AuthenticateClientM2MCommandHandler } from '../../../src/contexts/identity/application/slices/clients/commands/authenticate_client_m2m/handler';
import { RegisterClientCommandHandler } from '../../../src/contexts/identity/application/slices/clients/commands/register_client/handler';
import { UpdateClientCommandHandler } from '../../../src/contexts/identity/application/slices/clients/commands/update_client/handler';
import { RotateClientSecretCommandHandler } from '../../../src/contexts/identity/application/slices/clients/commands/rotate_client_secret/handler';
import { ListClientTenantBindingsQueryHandler } from '../../../src/contexts/identity/application/slices/clients/queries/list_client_tenant_bindings/handler';
import { CreateClientTenantBindingCommandHandler } from '../../../src/contexts/identity/application/slices/clients/commands/create_client_tenant_binding/handler';
import { UpdateClientTenantBindingCommandHandler } from '../../../src/contexts/identity/application/slices/clients/commands/update_client_tenant_binding/handler';
import { RevokeClientTenantBindingCommandHandler } from '../../../src/contexts/identity/application/slices/clients/commands/revoke_client_tenant_binding/handler';
import { IssueAuthorizationCodeCommandHandler } from '../../../src/contexts/identity/application/slices/oauth2_sessions/commands/issue_authorization_code/handler';
import { ExchangeAuthorizationCodeCommandHandler } from '../../../src/contexts/identity/application/slices/oauth2_sessions/commands/exchange_authorization_code/handler';
import { RotateRefreshTokenCommandHandler } from '../../../src/contexts/identity/application/slices/oauth2_sessions/commands/rotate_refresh_token/handler';
import { RevokeSessionCommandHandler } from '../../../src/contexts/identity/application/slices/oauth2_sessions/commands/revoke_session/handler';
import { GetOpenIdConfigurationQueryHandler } from '../../../src/contexts/identity/application/slices/oidc_discovery/queries/get_openid_configuration/handler';
import { GetJwksQueryHandler } from '../../../src/contexts/identity/application/slices/oidc_discovery/queries/get_jwks/handler';
import { GetSecretsStatusQueryHandler } from '../../../src/contexts/identity/application/slices/governance_security/queries/get_secrets_status/handler';
import { RotateSigningKeyCommandHandler } from '../../../src/contexts/identity/application/slices/governance_security/commands/rotate_signing_key/handler';
import { RotateDbCredentialsCommandHandler } from '../../../src/contexts/identity/application/slices/governance_security/commands/rotate_db_credentials/handler';
import { ListSecurityAuditEventsQueryHandler } from '../../../src/contexts/identity/application/slices/governance_security/queries/list_security_audit_events/handler';
import { GetPlatformPostureQueryHandler } from '../../../src/contexts/identity/application/slices/governance_security/queries/get_platform_posture/handler';
import type { ResolveClientTenantContextQueryHandler } from '../../../src/contexts/identity/application/slices/clients/queries/resolve_client_tenant_context/handler';
import { OAuth2ClientController } from '../rest/v1/oauth2/client.controller';
import { ClientBindingsController } from '../rest/v1/oauth2/client_bindings.controller';
import { OAuth2AuthorizeController } from '../rest/v1/oauth2/authorize.controller';
import { OAuth2TokenController } from '../rest/v1/oauth2/token.controller';
import { OAuth2SessionController } from '../rest/v1/oauth2/session.controller';
import { DiscoveryController } from '../rest/v1/oidc/discovery.controller';
import { SecretsController } from '../rest/v1/secrets/secrets.controller';
import { AuditController } from '../rest/v1/audit/audit.controller';
import { PlatformController } from '../rest/v1/platform/platform.controller';
import { HealthController } from '../rest/v1/health/health.controller';
import { MetricsController } from '../rest/v1/health/metrics.controller';
import { OpsController } from '../rest/v1/ops/ops.controller';
import type { AppDependencies, InfrastructureContainer } from './types';

function buildOAuth2AndDiscoveryControllers(
  infra: InfrastructureContainer,
  resolveClientTenantContextHandler: ResolveClientTenantContextQueryHandler
) {
  const publicIssuerUrl = process.env.PUBLIC_ISSUER_URL || 'http://localhost:4000';
  const validateClientOriginHandler = new ValidateClientOriginQueryHandler(
    infra.clientRepository,
    infra.cacheProvider,
    infra.cacheTtlSeconds
  );

  const oauth2ClientController = new OAuth2ClientController(
    validateClientOriginHandler,
    new ListClientsQueryHandler(infra.clientRepository),
    new RegisterClientCommandHandler(infra.clientRepository, infra.hashProvider, infra.auditLogger),
    new UpdateClientCommandHandler(infra.clientRepository, infra.auditLogger),
    new RotateClientSecretCommandHandler(infra.clientRepository, infra.hashProvider, infra.auditLogger)
  );

  const clientBindingsController = new ClientBindingsController(
    new ListClientTenantBindingsQueryHandler(infra.clientTenantBindingRepository),
    new CreateClientTenantBindingCommandHandler(
      infra.clientTenantBindingRepository,
      infra.clientRepository,
      infra.auditLogger,
      infra.cacheProvider
    ),
    new UpdateClientTenantBindingCommandHandler(
      infra.clientTenantBindingRepository,
      infra.auditLogger,
      infra.cacheProvider
    ),
    new RevokeClientTenantBindingCommandHandler(
      infra.clientTenantBindingRepository,
      infra.auditLogger,
      infra.cacheProvider
    )
  );

  const rotateRefreshTokenHandler = new RotateRefreshTokenCommandHandler(
    infra.refreshSessionRepository,
    infra.asymmetricKeyProvider,
    infra.auditLogger,
    { issuerUrl: publicIssuerUrl, tokenLifetimeSeconds: 900 },
    infra.metricsAdapter
  );

  const authorizeController = new OAuth2AuthorizeController(
    new IssueAuthorizationCodeCommandHandler(infra.clientRepository, infra.authCodeRepository, infra.auditLogger),
    resolveClientTenantContextHandler
  );
  const sessionController = new OAuth2SessionController(
    rotateRefreshTokenHandler,
    new RevokeSessionCommandHandler(infra.refreshSessionRepository)
  );
  const oauth2TokenController = new OAuth2TokenController(
    new AuthenticateClientM2MCommandHandler(
      infra.clientRepository,
      infra.hashProvider,
      infra.tokenProvider,
      infra.auditLogger,
      3600,
      infra.metricsAdapter
    ),
    new ExchangeAuthorizationCodeCommandHandler(
      infra.clientRepository,
      infra.authCodeRepository,
      infra.hashProvider,
      infra.asymmetricKeyProvider,
      infra.auditLogger,
      900,
      publicIssuerUrl,
      infra.metricsAdapter
    ),
    rotateRefreshTokenHandler
  );

  const discoveryController = new DiscoveryController(
    new GetOpenIdConfigurationQueryHandler(publicIssuerUrl),
    new GetJwksQueryHandler(infra.asymmetricKeyProvider)
  );

  return {
    validateClientOriginHandler,
    oauth2ClientController,
    clientBindingsController,
    authorizeController,
    sessionController,
    oauth2TokenController,
    discoveryController,
  };
}

export function buildPlatformAndOAuth2Controllers(
  infra: InfrastructureContainer,
  deps: AppDependencies | undefined,
  resolveClientTenantContextHandler: ResolveClientTenantContextQueryHandler
) {
  const oauth2AndOidc = buildOAuth2AndDiscoveryControllers(infra, resolveClientTenantContextHandler);

  const secretsController = new SecretsController({
    getSecretsStatusHandler: new GetSecretsStatusQueryHandler({
      asymmetricKeyProvider: infra.asymmetricKeyProvider,
      getPool: infra.getPool,
    }),
    rotateSigningKeyHandler: new RotateSigningKeyCommandHandler({
      asymmetricKeyProvider: infra.asymmetricKeyProvider,
      auditLogger: infra.auditLogger,
    }),
    rotateDbCredentialsHandler: new RotateDbCredentialsCommandHandler({
      getPool: infra.getPool,
      getDefaultDatabaseUrl: () => infra.resolvedDbUrl || process.env.DATABASE_URL,
      auditLogger: infra.auditLogger,
    }),
  });

  const auditController = new AuditController(new ListSecurityAuditEventsQueryHandler(infra.auditLogger));
  const platformController = new PlatformController(
    new GetPlatformPostureQueryHandler({
      asymmetricKeyProvider: infra.asymmetricKeyProvider,
      getPool: infra.getPool,
      auditLogger: infra.auditLogger,
    })
  );
  const healthController = new HealthController({
    healthCheckPort: deps?.healthCheckPort,
    dbHealthCheck: deps?.dbHealthCheck,
    cacheHealthCheck: deps?.cacheHealthCheck,
    keyVaultHealthCheck: deps?.keyVaultHealthCheck,
    poolManager: infra.poolManager,
    cacheProvider: infra.cacheProvider,
  });
  const metricsController = new MetricsController(infra.metricsAdapter);
  const opsController = new OpsController(infra.refreshSessionRepository);

  return {
    ...oauth2AndOidc,
    secretsController,
    auditController,
    platformController,
    healthController,
    metricsController,
    opsController,
  };
}
