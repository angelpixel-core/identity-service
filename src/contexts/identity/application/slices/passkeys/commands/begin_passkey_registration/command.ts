export interface BeginPasskeyRegistrationCommand {
  readonly userId: string;
  readonly email: string;
  readonly tenantId: string;
  readonly clientId?: string;
  readonly origin?: string;
  readonly ip?: string;
}
