import type { Express } from 'express';
import type { HttpContainer } from '@interfaces/http/container';

export function registerPlatformRoutes(app: Express, container: HttpContainer): void {
  const { platformController } = container.controllers;
  const { authMiddleware, requireRootAdmin } = container.security;

  app.get('/api/v1/platform/posture', authMiddleware, requireRootAdmin, platformController.getPosture);
}
