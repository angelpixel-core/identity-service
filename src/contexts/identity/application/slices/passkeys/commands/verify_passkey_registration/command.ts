export interface VerifyPasskeyRegistrationCommand {
  readonly userId: string;
  readonly tenantId: string;
  readonly response: unknown;
  readonly clientId?: string;
  readonly origin?: string;
  readonly ip?: string;
}
