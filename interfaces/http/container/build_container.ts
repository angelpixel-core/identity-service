import type { Express } from 'express';
import { createAuthMiddleware } from '../middlewares/auth.middleware';
import { createCrossTenantGuard } from '../guards/cross_tenant.guard';
import { createRootAdminGuard } from '../guards/root_admin.guard';
import { createInfrastructureContainer } from './infrastructure.wiring';
import { buildIdentityControllers } from './identity_controllers.wiring';
import { buildPlatformAndOAuth2Controllers } from './platform_controllers.wiring';
import type { AppDependencies, HttpContainer, InfrastructureContainer } from './types';
import type { LinkOrProvisionFederatedUserCommandHandler } from '../../../src/contexts/identity/application/slices/federation/commands/link_or_provision_federated_user/handler';

export type {
  AppDependencies,
  HttpContainer,
  HttpControllers,
  HttpSecurityHandlers,
  InfrastructureContainer,
} from './types';

function bindAppLocals(
  app: Express,
  infra: InfrastructureContainer,
  linkOrProvisionFederatedUserHandler: LinkOrProvisionFederatedUserCommandHandler
): void {
  app.locals.metricsAdapter = infra.metricsAdapter;
  app.locals.auditLogger = infra.auditLogger;
  app.locals.poolManager = infra.poolManager;
  app.locals.dbSslOptions = infra.dbSslOptions;
  app.locals.secretWatcher = infra.secretWatcher;
  app.locals.userRepository = infra.userRepository;
  app.locals.clientRepository = infra.clientRepository;
  app.locals.authCodeRepository = infra.authCodeRepository;
  app.locals.refreshSessionRepository = infra.refreshSessionRepository;
  app.locals.federatedIdentityRepository = infra.federatedIdentityRepository;
  if (infra.transactionRunner) {
    app.locals.transactionRunner = infra.transactionRunner;
  }
  app.locals.asymmetricKeyProvider = infra.asymmetricKeyProvider;
  app.locals.federationStateManager = infra.federationStateManager;
  app.locals.googleAdapter = infra.googleAdapter;
  app.locals.microsoftAdapter = infra.microsoftAdapter;
  app.locals.linkOrProvisionFederatedUserHandler = linkOrProvisionFederatedUserHandler;
}

/**
 * Composition Root modular de la capa HTTP (Express Driver Adapter).
 * Construye infraestructura, handlers, controladores, middlewares y guards,
 * y registra las dependencias esperadas en `app.locals`.
 */
export function buildContainer(app: Express, deps?: AppDependencies): HttpContainer {
  const infrastructure = createInfrastructureContainer(app, deps);
  const identity = buildIdentityControllers(infrastructure, deps);
  const platform = buildPlatformAndOAuth2Controllers(
    infrastructure,
    deps,
    identity.resolveClientTenantContextHandler
  );

  bindAppLocals(app, infrastructure, identity.linkOrProvisionFederatedUserHandler);

  return {
    infrastructure,
    controllers: {
      authController: identity.authController,
      userController: identity.userController,
      passkeyController: identity.passkeyController,
      kycController: identity.kycController,
      federationController: identity.federationController,
      tenantFederationController: identity.tenantFederationController,
      tenantPolicyController: identity.tenantPolicyController,
      discoveryController: platform.discoveryController,
      oauth2ClientController: platform.oauth2ClientController,
      clientBindingsController: platform.clientBindingsController,
      authorizeController: platform.authorizeController,
      sessionController: platform.sessionController,
      oauth2TokenController: platform.oauth2TokenController,
      secretsController: platform.secretsController,
      auditController: platform.auditController,
      platformController: platform.platformController,
      healthController: platform.healthController,
      metricsController: platform.metricsController,
      opsController: platform.opsController,
    },
    security: {
      authMiddleware: createAuthMiddleware(infrastructure.tokenProvider, infrastructure.auditLogger),
      crossTenantGuard: createCrossTenantGuard(infrastructure.auditLogger),
      requireRootAdmin: createRootAdminGuard(infrastructure.auditLogger),
      validateClientOriginHandler: platform.validateClientOriginHandler,
    },
    linkOrProvisionFederatedUserHandler: identity.linkOrProvisionFederatedUserHandler,
  };
}

export const createContainer = buildContainer;
