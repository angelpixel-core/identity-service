export interface ListClientsQuery {
  readonly tenantId: string;
  readonly isRootOperator: boolean;
  readonly hasExplicitTenantHeader: boolean;
}
