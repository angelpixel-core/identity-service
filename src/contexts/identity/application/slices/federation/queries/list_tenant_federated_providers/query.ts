export interface ListTenantFederatedProvidersQuery {
  readonly targetTenantId: string;
  readonly callerTenantId: string;
  readonly isRootOperator?: boolean;
}
