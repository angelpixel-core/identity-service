export interface RevokeClientTenantBindingCommand {
  readonly bindingId: string;
  readonly clientId: string;
  readonly callerTenantId: string;
  readonly isRootOperator?: boolean;
  readonly actorUserId?: string;
}
