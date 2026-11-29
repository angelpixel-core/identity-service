import type { Express } from 'express';
import type { HttpContainer } from '@interfaces/http/container';
import { tenantContextMiddleware } from '@interfaces/http/middlewares/tenant_context.middleware';
import { createClientAuthorizationGuard } from '@interfaces/http/guards/client_authorization.guard';

export function registerOAuth2Routes(app: Express, container: HttpContainer): void {
  const {
    oauth2ClientController,
    clientBindingsController,
    authorizeController,
    oauth2TokenController,
    sessionController,
  } = container.controllers;
  const { authMiddleware, validateClientOriginHandler } = container.security;

  app.get('/api/v1/oauth2/clients', tenantContextMiddleware, authMiddleware, oauth2ClientController.listClients);
  app.get('/api/v1/clients', tenantContextMiddleware, authMiddleware, oauth2ClientController.listClients);
  app.post('/api/v1/clients', tenantContextMiddleware, authMiddleware, oauth2ClientController.registerClient);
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
  app.post(
    '/api/v1/oauth2/clients/validate',
    createClientAuthorizationGuard(validateClientOriginHandler),
    oauth2ClientController.validateClientOrigin
  );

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

  app.get('/oauth2/authorize', authorizeController.authorize);
  app.post('/oauth2/authorize', authorizeController.authorize);
  app.get('/api/v1/oauth2/authorize', authorizeController.authorize);
  app.post('/api/v1/oauth2/authorize', authorizeController.authorize);

  app.post('/api/v1/oauth2/token', oauth2TokenController.issueToken);
  app.post('/oauth2/token', oauth2TokenController.issueToken);

  app.post('/oauth2/refresh', sessionController.refresh);
  app.post('/api/v1/oauth2/refresh', sessionController.refresh);
  app.post('/oauth2/revoke', sessionController.revoke);
  app.post('/api/v1/oauth2/revoke', sessionController.revoke);
}
