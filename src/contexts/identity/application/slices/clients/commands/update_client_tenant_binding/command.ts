export interface UpdateClientTenantBindingCommand {
  readonly bindingId: string;
  readonly clientId: string;
  readonly callerTenantId: string;
  readonly isRootOperator?: boolean;
  readonly customDomain?: string | null;
  readonly allowedRedirectUris?: string[];
  readonly allowedCorsOrigins?: string[];
  readonly isActive?: boolean;
  readonly actorUserId?: string;
}
