import type { Express } from 'express';
import type { HttpContainer } from '@interfaces/http/container';

export function registerOidcRoutes(app: Express, container: HttpContainer): void {
  const { discoveryController } = container.controllers;

  app.get('/.well-known/openid-configuration', discoveryController.getOpenIdConfiguration);
  app.get('/.well-known/jwks.json', discoveryController.getJwks);
}
