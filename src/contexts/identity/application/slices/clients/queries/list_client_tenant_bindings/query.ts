export interface ListClientTenantBindingsQuery {
  readonly clientId: string;
  readonly callerTenantId: string;
  readonly isRootOperator: boolean;
}
