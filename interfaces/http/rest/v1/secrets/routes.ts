import type { Express } from 'express';
import type { HttpContainer } from '@interfaces/http/container';

export function registerSecretsRoutes(app: Express, container: HttpContainer): void {
  const { secretsController } = container.controllers;
  const { authMiddleware, requireRootAdmin } = container.security;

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
}
