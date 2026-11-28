export interface ResolvedClientTenantContextDTO {
  readonly bindingId: string;
  readonly clientId: string;
  readonly tenantId: string;
  readonly customDomain: string | null;
  readonly allowedRedirectUris: string[];
  readonly allowedCorsOrigins: string[];
}
