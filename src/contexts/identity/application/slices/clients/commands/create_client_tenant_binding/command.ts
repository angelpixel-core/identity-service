export interface CreateClientTenantBindingCommand {
  readonly clientId: string;
  readonly tenantId: string;
  readonly callerTenantId: string;
  readonly isRootOperator?: boolean;
  readonly customDomain?: string | null;
  readonly allowedRedirectUris?: string[];
  readonly allowedCorsOrigins?: string[];
  readonly actorUserId?: string;
}
