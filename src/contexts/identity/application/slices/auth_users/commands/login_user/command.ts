export interface LoginUserCommand {
  readonly tenantId: string;
  readonly email: string;
  readonly password: string;
  readonly ip?: string;
}
