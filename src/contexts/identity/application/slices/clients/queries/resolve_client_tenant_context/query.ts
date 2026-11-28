export interface ResolveClientTenantContextQuery {
  readonly clientId: string;
  readonly tenantId?: string;
  readonly domain?: string;
  readonly redirectUri?: string;
  readonly origin?: string;
  readonly ip?: string;
}
