import type { Express } from 'express';
import type { HttpContainer } from '@interfaces/http/container';

export function registerHealthRoutes(app: Express, container: HttpContainer): void {
  const { healthController, metricsController } = container.controllers;

  app.get('/health/live', healthController.getLiveness);
  app.get('/health/liveness', healthController.getLiveness);
  app.get('/health/ready', healthController.getReadiness);
  app.get('/health/readiness', healthController.getReadiness);
  app.get('/health', healthController.getHealth);
  app.get('/metrics', metricsController.getMetrics);
}
