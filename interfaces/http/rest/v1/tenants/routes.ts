import type { Express } from 'express';
import type { HttpContainer } from '@interfaces/http/container';
import { tenantContextMiddleware } from '@interfaces/http/middlewares/tenant_context.middleware';

export function registerTenantRoutes(app: Express, container: HttpContainer): void {
  const { tenantPolicyController, tenantFederationController } = container.controllers;
  const { authMiddleware } = container.security;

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
}
