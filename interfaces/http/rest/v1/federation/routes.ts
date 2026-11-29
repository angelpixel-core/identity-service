import type { Express } from 'express';
import type { HttpContainer } from '@interfaces/http/container';

export function registerFederationRoutes(app: Express, container: HttpContainer): void {
  const { federationController } = container.controllers;

  app.get('/api/v1/auth/federation/status', federationController.status);
  app.get('/api/v1/auth/federation/:provider/login', federationController.login);
  app.get('/api/v1/auth/federation/:provider/callback', federationController.callback);
  app.post('/api/v1/auth/federation/:provider/callback', federationController.callback);
  app.get('/auth/federation/:provider/login', federationController.login);
  app.get('/auth/federation/:provider/callback', federationController.callback);
  app.post('/auth/federation/:provider/callback', federationController.callback);
}
