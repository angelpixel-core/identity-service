export interface RemoveTenantFederatedProviderCommand {
  readonly targetTenantId: string;
  readonly callerTenantId: string;
  readonly callerRoles?: readonly string[];
  readonly isRootOperator?: boolean;
  readonly actorId: string;
  readonly providerKey: string;
}
