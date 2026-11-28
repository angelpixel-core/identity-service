import { z, type ZodError } from 'zod';
import { OAuth2AuthenticationError } from '../../../../../src/contexts/identity/domain/exceptions/oauth2/error';

const SUPPORTED_GRANT_TYPES = new Set([
  'client_credentials',
  'authorization_code',
  'refresh_token',
]);

export const OAuth2TokenRequestSchema = z.object({
  grantType: z.string().trim().min(1, 'Missing grant_type parameter'),
  clientId: z.string().optional().default(''),
  clientSecret: z.string().optional().default(''),
  scope: z.string().optional(),
  code: z.string().optional(),
  redirectUri: z.string().optional(),
  codeVerifier: z.string().optional(),
  refreshToken: z.string().optional(),
  ip: z.string().optional(),
});

export type OAuth2TokenRequestDTO = z.infer<typeof OAuth2TokenRequestSchema>;

function toOAuth2SchemaError(zodError: ZodError): OAuth2AuthenticationError {
  const firstIssue = zodError.issues[0];
  const fallback =
    firstIssue?.path[0] === 'grantType'
      ? 'Missing grant_type parameter'
      : 'Invalid OAuth2 token request parameters';
  return new OAuth2AuthenticationError('invalid_request', firstIssue?.message || fallback, 400);
}

function assertSupportedGrantType(grantType: string): void {
  if (!SUPPORTED_GRANT_TYPES.has(grantType)) {
    throw new OAuth2AuthenticationError(
      'unsupported_grant_type',
      `Unsupported grant_type: "${grantType}". Supported: "client_credentials", "authorization_code", "refresh_token".`,
      400
    );
  }
}

function assertClientIdForGrant(data: OAuth2TokenRequestDTO): void {
  const needsClientId =
    data.grantType === 'client_credentials' || data.grantType === 'authorization_code';
  if (needsClientId && data.clientId.trim().length === 0) {
    throw new OAuth2AuthenticationError('invalid_request', 'Missing client_id parameter', 400);
  }
}

/**
 * Valida parámetros de emisión de tokens y traduce errores a RFC 6749 Sección 5.2.
 */
export function validateOAuth2TokenRequest(rawParams: unknown): OAuth2TokenRequestDTO {
  const result = OAuth2TokenRequestSchema.safeParse(rawParams);
  if (!result.success) {
    throw toOAuth2SchemaError(result.error);
  }

  assertSupportedGrantType(result.data.grantType);
  assertClientIdForGrant(result.data);
  return result.data;
}
