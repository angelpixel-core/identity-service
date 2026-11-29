import type { Express } from 'express';
import type { HttpContainer } from '@interfaces/http/container';
import { tenantContextMiddleware } from '@interfaces/http/middlewares/tenant_context.middleware';

export function registerIdentityRoutes(app: Express, container: HttpContainer): void {
  const { authController, passkeyController, kycController, userController } = container.controllers;
  const { authMiddleware, crossTenantGuard } = container.security;

  app.post('/api/v1/auth/register', tenantContextMiddleware, authController.register);
  app.post('/api/v1/auth/login', tenantContextMiddleware, authController.login);
  app.get('/api/v1/auth/me', tenantContextMiddleware, authMiddleware, authController.getProfile);
  app.get('/api/v1/auth/config', authController.getAuthConfig);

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
  app.get('/api/v1/auth/passkeys', tenantContextMiddleware, authMiddleware, passkeyController.listPasskeys);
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
}
