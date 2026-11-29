import { DomainValidationError } from '@identity/domain/exceptions/user/error';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';

export type FederatedProviderProtocol = 'oidc' | 'oauth2';

export interface CreateTenantFederatedProviderProps {
  readonly id: string;
  readonly tenantId: TenantId;
  readonly providerKey: string;
  readonly displayName: string;
  readonly protocol: FederatedProviderProtocol;
  readonly issuerUrl: string;
  readonly authorizationEndpoint?: string | null;
  readonly tokenEndpoint?: string | null;
  readonly jwksUri?: string | null;
  readonly clientId: string;
  readonly encryptedClientSecret: string;
  readonly scopes?: readonly string[];
  readonly enabled?: boolean;
}

export interface ReconstituteTenantFederatedProviderProps
  extends CreateTenantFederatedProviderProps {
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface SafeTenantFederatedProviderDto {
  readonly id: string;
  readonly tenantId: string;
  readonly providerKey: string;
  readonly displayName: string;
  readonly protocol: FederatedProviderProtocol;
  readonly issuerUrl: string;
  readonly authorizationEndpoint: string | null;
  readonly tokenEndpoint: string | null;
  readonly jwksUri: string | null;
  readonly clientId: string;
  readonly hasClientSecret: true;
  readonly scopes: readonly string[];
  readonly enabled: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TenantFederatedProviderPatch {
  readonly displayName?: string;
  readonly protocol?: FederatedProviderProtocol;
  readonly issuerUrl?: string;
  readonly authorizationEndpoint?: string | null;
  readonly tokenEndpoint?: string | null;
  readonly jwksUri?: string | null;
  readonly clientId?: string;
  readonly encryptedClientSecret?: string;
  readonly scopes?: readonly string[];
  readonly enabled?: boolean;
}

const PROVIDER_KEY_REGEX = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;

export function normalizeProviderKey(raw: string): string {
  const normalized = raw.trim().toLowerCase();
  if (!PROVIDER_KEY_REGEX.test(normalized)) {
    throw new DomainValidationError(
      `Invalid providerKey "${raw}": must be 3-64 lowercase alphanumeric/hyphen characters`
    );
  }
  return normalized;
}

export function validateProviderUrl(raw: string, fieldName: string): string {
  const trimmed = raw.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new DomainValidationError(`Invalid ${fieldName} "${raw}": must be a valid URL`);
  }
  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new DomainValidationError(
      `Invalid ${fieldName} "${raw}": must use https:// (or http://localhost in dev/test)`
    );
  }
  return trimmed;
}

export function normalizeOptionalUrl(raw: string | null | undefined, fieldName: string): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return validateProviderUrl(trimmed, fieldName);
}
