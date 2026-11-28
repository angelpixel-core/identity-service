export interface BeginPasskeyAuthenticationCommand {
  readonly tenantId: string;
  readonly email?: string;
  readonly clientId?: string;
  readonly origin?: string;
  readonly ip?: string;
}
