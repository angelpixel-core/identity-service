export interface VerifyPasskeyAuthenticationCommand {
  readonly tenantId: string;
  readonly response: unknown;
  readonly challenge?: string;
  readonly clientId?: string;
  readonly origin?: string;
  readonly ip?: string;
}

export interface PasskeyAuthSuccessDTO {
  readonly accessToken: string;
  readonly refreshToken?: string;
  readonly userId: string;
  readonly email: string;
  readonly tenantId: string;
  readonly roles: readonly string[];
  readonly amr: readonly string[];
}
