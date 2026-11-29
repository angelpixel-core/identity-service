export interface GetTenantPolicyQuery {
  readonly targetTenantId: string;
  readonly callerTenantId: string;
  readonly isRootOperator?: boolean;
}
