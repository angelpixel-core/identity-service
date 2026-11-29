import type { Express } from 'express';
import type { HttpContainer } from '@interfaces/http/container';
import { registerHealthRoutes } from './health/routes';
import { registerOidcRoutes } from './oidc/routes';
import { registerIdentityRoutes } from './identity/routes';
import { registerOAuth2Routes } from './oauth2/routes';
import { registerFederationRoutes } from './federation/routes';
import { registerTenantRoutes } from './tenants/routes';
import { registerSecretsRoutes } from './secrets/routes';
import { registerAuditRoutes } from './audit/routes';
import { registerPlatformRoutes } from './platform/routes';
import { registerOpsRoutes } from './ops/routes';
import { registerDocsRoutes } from './docs/routes';

export function registerHttpRoutes(app: Express, container: HttpContainer): void {
  registerHealthRoutes(app, container);
  registerOidcRoutes(app, container);
  registerIdentityRoutes(app, container);
  registerSecretsRoutes(app, container);
  registerAuditRoutes(app, container);
  registerPlatformRoutes(app, container);
  registerOpsRoutes(app, container);
  registerOAuth2Routes(app, container);
  registerTenantRoutes(app, container);
  registerFederationRoutes(app, container);
  registerDocsRoutes(app);
}
