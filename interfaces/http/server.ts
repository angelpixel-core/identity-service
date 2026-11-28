import dotenv from 'dotenv';
if (process.env.NODE_ENV !== 'test' && !process.env.JEST_WORKER_ID) {
  dotenv.config();
}

import fs from 'fs';
import path from 'path';
import express, { Express, Request, Response, NextFunction } from 'express';
import swaggerUi from 'swagger-ui-express';
import yaml from 'yaml';
import { createMetricsMiddleware } from '../../src/contexts/shared/infrastructure/telemetry/metrics_middleware';
import { traceContextMiddleware } from './middlewares/trace_context.middleware';
import { tenantContextMiddleware } from './middlewares/tenant_context.middleware';
import { cookiesMiddleware } from './middlewares/cookies.middleware';
import { clientAuthorizationMiddleware } from './middlewares/client_authorization.middleware';
import { createContainer, type AppDependencies } from './container';

export type { AppDependencies } from './container';

/**
 * Factoría de la aplicación Express (Driver Adapter HTTP).
 * Permite inyección de dependencias para tests y entornos productivos.
 */
export function createApp(deps?: AppDependencies): Express {
  const app = express();
  const container = createContainer(app, deps);
  const { infrastructure, controllers, security } = container;
  const { authMiddleware, crossTenantGuard, requireRootAdmin, validateClientOriginHandler } = security;
  const {
    authController,
    userController,
    passkeyController,
    kycController,
    federationController,
    tenantFederationController,
    tenantPolicyController,
    discoveryController,
    oauth2ClientController,
    clientBindingsController,
    authorizeController,
    sessionController,
    oauth2TokenController,
    secretsController,
    auditController,
    platformController,
    healthController,
    metricsController,
    opsController,
  } = controllers;

  // Habilitar confianza de proxy inverso (Nginx Ingress) para propagación de X-Forwarded-*
  app.set('trust proxy', true);

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Middleware de correlación distribuida de peticiones y trazabilidad W3C (US-20)
  app.use(traceContextMiddleware);

  // Middleware de métricas estructuradas OpenTelemetry y Golden Signals (US-21)
  app.use(createMetricsMiddleware(infrastructure.metricsAdapter));

  // Middleware ligero para parsing de cookies sin dependencias externas
  app.use(cookiesMiddleware);

  // Rutas de Diagnóstico, Health Probes (US-13 & US-14) y Métricas OpenMetrics (US-21)
  app.get('/health/live', healthController.getLiveness);
  app.get('/health/liveness', healthController.getLiveness);
  app.get('/health/ready', healthController.getReadiness);
  app.get('/health/readiness', healthController.getReadiness);
  app.get('/health', healthController.getHealth);
  app.get('/metrics', metricsController.getMetrics);

  // Rutas de Descubrimiento OIDC y JWKS (RFC 8414 & RFC 7517)
  app.get('/.well-known/openid-configuration', discoveryController.getOpenIdConfiguration);
  app.get('/.well-known/jwks.json', discoveryController.getJwks);

  // Rutas de Identidad y Autenticación v1
  app.post('/api/v1/auth/register', tenantContextMiddleware, authController.register);
  app.post('/api/v1/auth/login', tenantContextMiddleware, authController.login);
  app.get('/api/v1/auth/me', tenantContextMiddleware, authMiddleware, authController.getProfile);
  app.post(
    '/api/v1/auth/passkeys/register/options',
    tenantContextMiddleware,
    authMiddleware,
    passkeyController.beginRegistration
  );
  app.post(
    '/api/v1/auth/passkeys/register/verify',
    tenantContextMiddleware,
    authMiddleware,
    passkeyController.verifyRegistration
  );
  app.get(
    '/api/v1/auth/passkeys',
    tenantContextMiddleware,
    authMiddleware,
    passkeyController.listPasskeys
  );
  app.delete(
    '/api/v1/auth/passkeys/:id',
    tenantContextMiddleware,
    authMiddleware,
    passkeyController.revokePasskey
  );
  app.post(
    '/api/v1/auth/passkeys/login/options',
    tenantContextMiddleware,
    passkeyController.beginAuthentication
  );
  app.post(
    '/api/v1/auth/passkeys/login/verify',
    tenantContextMiddleware,
    passkeyController.verifyAuthentication
  );
  app.post(
    '/api/v1/auth/kyc/sessions',
    tenantContextMiddleware,
    authMiddleware,
    kycController.startSession
  );
  app.get(
    '/api/v1/auth/kyc/status',
    tenantContextMiddleware,
    authMiddleware,
    kycController.getStatus
  );
  app.post(
    '/api/v1/auth/kyc/webhooks/result',
    tenantContextMiddleware,
    kycController.handleWebhookResult
  );

  // Rutas de Usuarios con Zero-Trust Guard & Anti-Enumeration (US-06)
  app.get(
    '/api/v1/users/:userId',
    tenantContextMiddleware,
    authMiddleware,
    crossTenantGuard,
    userController.getUserById
  );
  app.patch(
    '/api/v1/users/:userId',
    tenantContextMiddleware,
    authMiddleware,
    crossTenantGuard,
    userController.updateUser
  );
  app.delete(
    '/api/v1/users/:userId',
    tenantContextMiddleware,
    authMiddleware,
    crossTenantGuard,
    userController.deleteUser
  );

  // Rutas de Gobernanza de Secretos en Caliente (US-16 & ADR-0009 — Root Superadmin Only)
  app.get('/api/v1/secrets/status', authMiddleware, requireRootAdmin, secretsController.getStatus);
  app.post(
    '/api/v1/secrets/rotate-signing-key',
    authMiddleware,
    requireRootAdmin,
    secretsController.rotateSigningKey
  );
  app.post(
    '/api/v1/secrets/rotate-db-credentials',
    authMiddleware,
    requireRootAdmin,
    secretsController.rotateDbCredentials
  );

  // Rutas de Auditoría Estructurada de Seguridad (US-19 & ADR-0009 — Root Superadmin Only)
  app.get('/api/v1/audit/events', authMiddleware, requireRootAdmin, auditController.getEvents);
  app.get('/api/v1/audit/stream', authMiddleware, requireRootAdmin, auditController.streamEvents);

  // Rutas de Postura Agregada de Plataforma (US-26 & ADR-0009 — Root Superadmin Only)
  app.get('/api/v1/platform/posture', authMiddleware, requireRootAdmin, platformController.getPosture);

  // Rutas de Operaciones y Reseed (Dev/Test Ops)
  app.post('/api/v1/ops/reseed-dev-sessions', opsController.reseedDevSessions);

  // Rutas OAuth2 / Client Registry v1
  app.get(
    '/api/v1/oauth2/clients',
    tenantContextMiddleware,
    authMiddleware,
    oauth2ClientController.listClients
  );
  app.get(
    '/api/v1/clients',
    tenantContextMiddleware,
    authMiddleware,
    oauth2ClientController.listClients
  );
  app.post(
    '/api/v1/clients',
    tenantContextMiddleware,
    authMiddleware,
    oauth2ClientController.registerClient
  );
  app.patch(
    '/api/v1/clients/:clientId',
    tenantContextMiddleware,
    authMiddleware,
    oauth2ClientController.updateClient
  );
  app.post(
    '/api/v1/clients/:clientId/rotate-secret',
    tenantContextMiddleware,
    authMiddleware,
    oauth2ClientController.rotateClientSecret
  );
  app.get('/api/v1/auth/config', authController.getAuthConfig);
  app.get(
    '/api/v1/clients/:clientId/bindings',
    tenantContextMiddleware,
    authMiddleware,
    clientBindingsController.listBindings
  );
  app.post(
    '/api/v1/clients/:clientId/bindings',
    tenantContextMiddleware,
    authMiddleware,
    clientBindingsController.createBinding
  );
  app.patch(
    '/api/v1/clients/:clientId/bindings/:bindingId',
    tenantContextMiddleware,
    authMiddleware,
    clientBindingsController.updateBinding
  );
  app.delete(
    '/api/v1/clients/:clientId/bindings/:bindingId',
    tenantContextMiddleware,
    authMiddleware,
    clientBindingsController.revokeBinding
  );
  app.get(
    '/api/v1/tenants/:tenantId/policy',
    tenantContextMiddleware,
    authMiddleware,
    tenantPolicyController.getPolicy
  );
  app.put(
    '/api/v1/tenants/:tenantId/policy',
    tenantContextMiddleware,
    authMiddleware,
    tenantPolicyController.upsertPolicy
  );
  app.get(
    '/api/v1/tenants/:tenantId/federation/providers',
    tenantContextMiddleware,
    authMiddleware,
    tenantFederationController.listProviders
  );
  app.post(
    '/api/v1/tenants/:tenantId/federation/providers',
    tenantContextMiddleware,
    authMiddleware,
    tenantFederationController.upsertProvider
  );
  app.delete(
    '/api/v1/tenants/:tenantId/federation/providers/:providerKey',
    tenantContextMiddleware,
    authMiddleware,
    tenantFederationController.removeProvider
  );
  app.post(
    '/api/v1/oauth2/clients/validate',
    clientAuthorizationMiddleware(validateClientOriginHandler),
    oauth2ClientController.validateClientOrigin
  );

  // Rutas OAuth2 Authorize (RFC 6749 & RFC 7636)
  app.get('/oauth2/authorize', authorizeController.authorize);
  app.post('/oauth2/authorize', authorizeController.authorize);
  app.get('/api/v1/oauth2/authorize', authorizeController.authorize);
  app.post('/api/v1/oauth2/authorize', authorizeController.authorize);

  // Rutas OAuth2 Token (RFC 6749 & RFC 7636)
  app.post('/api/v1/oauth2/token', oauth2TokenController.issueToken);
  app.post('/oauth2/token', oauth2TokenController.issueToken);

  // Rutas de Sesión y Rotación de Refresh Tokens (US-09 & RFC 6749 / RFC 7009)
  app.post('/oauth2/refresh', sessionController.refresh);
  app.post('/api/v1/oauth2/refresh', sessionController.refresh);
  app.post('/oauth2/revoke', sessionController.revoke);
  app.post('/api/v1/oauth2/revoke', sessionController.revoke);

  // Rutas de Identidad Federada (External OIDC Providers - US-10)
  app.get('/api/v1/auth/federation/status', federationController.status);
  app.get('/api/v1/auth/federation/:provider/login', federationController.login);
  app.get('/api/v1/auth/federation/:provider/callback', federationController.callback);
  app.post('/api/v1/auth/federation/:provider/callback', federationController.callback);
  app.get('/auth/federation/:provider/login', federationController.login);
  app.get('/auth/federation/:provider/callback', federationController.callback);
  app.post('/auth/federation/:provider/callback', federationController.callback);

  // Cargar especificación OpenAPI declarativa y montar Swagger UI
  const openApiYamlPath = path.resolve(__dirname, '../../docs/openapi.yaml');
  let openApiSpec: any = null;
  if (fs.existsSync(openApiYamlPath)) {
    try {
      const openApiContent = fs.readFileSync(openApiYamlPath, 'utf8');
      openApiSpec = yaml.parse(openApiContent);
    } catch (e) {
      console.error('Failed to parse openapi.yaml:', e);
    }
  }

  if (openApiSpec) {
    app.get('/api/docs/openapi.json', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/json');
      res.json(openApiSpec);
    });
    app.get('/api/docs/openapi.yaml', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'text/yaml');
      res.sendFile(openApiYamlPath);
    });
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  }

  // Manejador global de errores no capturados
  app.use((_err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'Internal Server Error' });
  });

  return app;
}

export const app = createApp();

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  const server = app.listen(PORT, async () => {
    console.log(`Identity Service HTTP Server listening on port ${PORT}`);
    if (app.locals.secretWatcher) {
      try {
        await app.locals.secretWatcher.start();
        console.log('SecretWatcherService initialized and watching for CSI secret changes');
      } catch (err) {
        console.error('Failed to start SecretWatcherService:', err);
      }
    }
    if (process.env.DATABASE_URL && process.env.NODE_ENV !== 'test') {
      console.log(`Connected to PostgreSQL: ${process.env.DATABASE_URL}`);
    } else {
      console.log('Running in isolated in-memory storage mode');
    }
  });

  const gracefulShutdown = async (signal: string) => {
    console.log(`Received ${signal}, initiating graceful shutdown...`);
    if (app.locals.secretWatcher) {
      app.locals.secretWatcher.stop();
    }
    if (app.locals.poolManager) {
      await app.locals.poolManager.close();
    }
    if (app.locals.metricsAdapter) {
      try {
        await app.locals.metricsAdapter.shutdown();
      } catch (err) {
        console.error('Error shutting down metricsAdapter:', err);
      }
    }
    server.close(() => {
      console.log('HTTP server closed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}
