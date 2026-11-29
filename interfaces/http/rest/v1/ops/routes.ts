import type { Express } from 'express';
import type { HttpContainer } from '@interfaces/http/container';

export function registerOpsRoutes(app: Express, container: HttpContainer): void {
  const { opsController } = container.controllers;

  app.post('/api/v1/ops/reseed-dev-sessions', opsController.reseedDevSessions);
}
