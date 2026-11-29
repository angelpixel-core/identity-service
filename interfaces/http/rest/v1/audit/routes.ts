import type { Express } from 'express';
import type { HttpContainer } from '@interfaces/http/container';

export function registerAuditRoutes(app: Express, container: HttpContainer): void {
  const { auditController } = container.controllers;
  const { authMiddleware, requireRootAdmin } = container.security;

  app.get('/api/v1/audit/events', authMiddleware, requireRootAdmin, auditController.getEvents);
  app.get('/api/v1/audit/stream', authMiddleware, requireRootAdmin, auditController.streamEvents);
}
