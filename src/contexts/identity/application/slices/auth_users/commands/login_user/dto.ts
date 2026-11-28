export interface LoginUserResponseDTO {
  readonly userId: string;
  readonly email: string;
  readonly tenantId: string;
  readonly roles: readonly string[];
  readonly phone: string | null;
  readonly accessToken: string;
}
