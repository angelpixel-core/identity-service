import { ClientId } from '@identity/domain/value_objects/client_id/value';
import { OriginDomain } from '@identity/domain/value_objects/origin_domain/value';
import { GrantType } from '@identity/domain/value_objects/grant_type/value';
import { Scope } from '@identity/domain/value_objects/scope/value';
import { DomainValidationError } from '@identity/domain/exceptions/user/error';

export type ClientType = 'confidential' | 'public';
export type ClientProfile = 'spa' | 'web' | 'native' | 'm2m';
export type ClientStatus = 'active' | 'suspended';

export interface CreateClientApplicationProps {
  id: string;
  tenantId?: string;
  clientId: ClientId;
  clientSecretHash?: string | null;
  previousSecretHash?: string | null;
  secretGraceExpiresAt?: Date | null;
  clientName: string;
  clientType: ClientType;
  clientProfile?: ClientProfile;
  allowedOrigins: OriginDomain[];
  redirectUris: string[];
  allowedGrantTypes: (GrantType | string)[];
  scopes: (Scope | string)[];
  isActive?: boolean;
  status?: ClientStatus;
}

export interface ReconstituteClientApplicationProps extends CreateClientApplicationProps {
  createdAt: Date;
  updatedAt: Date;
}

export interface InternalClientApplicationProps {
  id: string;
  tenantId: string;
  clientId: ClientId;
  clientSecretHash: string | null;
  previousSecretHash: string | null;
  secretGraceExpiresAt: Date | null;
  clientName: string;
  clientType: ClientType;
  clientProfile: ClientProfile;
  allowedOrigins: OriginDomain[];
  redirectUris: string[];
  allowedGrantTypes: GrantType[];
  scopes: Scope[];
  isActive: boolean;
  status: ClientStatus;
  createdAt: Date;
  updatedAt: Date;
}

function assertClientSecretInvariants(
  clientType: ClientType,
  clientSecretHash: string | null | undefined,
  grantTypeVOs: GrantType[]
): void {
  if (clientType === 'public') {
    if (clientSecretHash !== undefined && clientSecretHash !== null && clientSecretHash.trim().length > 0) {
      throw new DomainValidationError('Public client applications cannot possess a client_secret');
    }
    if (grantTypeVOs.some((g) => g.getValue() === 'client_credentials')) {
      throw new DomainValidationError('Public client applications cannot be granted client_credentials flow');
    }
    return;
  }
  if (clientType === 'confidential') {
    if (!clientSecretHash || clientSecretHash.trim().length === 0) {
      throw new DomainValidationError('Confidential client applications must provide a client_secret_hash');
    }
    return;
  }
  throw new DomainValidationError(
    `Invalid client_type: "${clientType}". Must be "confidential" or "public".`
  );
}

function assertRequiredClientFields(props: CreateClientApplicationProps): void {
  if (!props.id || props.id.trim().length === 0) {
    throw new DomainValidationError('ClientApplication id cannot be empty');
  }
  if (!props.clientName || props.clientName.trim().length === 0) {
    throw new DomainValidationError('ClientApplication name cannot be empty');
  }
  if (!props.allowedOrigins || props.allowedOrigins.length === 0) {
    throw new DomainValidationError('Client applications must specify at least one allowed origin');
  }
}

function resolveClientProfileAndStatus(props: CreateClientApplicationProps): {
  clientProfile: ClientProfile;
  isActive: boolean;
  status: ClientStatus;
} {
  const defaultProfile: ClientProfile = props.clientType === 'confidential' ? 'm2m' : 'spa';
  const isActive = props.status !== undefined ? props.status === 'active' : (props.isActive ?? true);
  return {
    clientProfile: props.clientProfile ?? defaultProfile,
    isActive,
    status: isActive ? 'active' : 'suspended',
  };
}

export function normalizeAndValidateClientProps(
  props: CreateClientApplicationProps
): Omit<InternalClientApplicationProps, 'createdAt' | 'updatedAt'> {
  assertRequiredClientFields(props);

  const grantTypeVOs = (props.allowedGrantTypes || []).map((g) =>
    g instanceof GrantType ? g : GrantType.create(g)
  );
  const scopeVOs = (props.scopes || []).map((s) => (s instanceof Scope ? s : Scope.create(s)));

  assertClientSecretInvariants(props.clientType, props.clientSecretHash, grantTypeVOs);

  const { clientProfile, isActive, status } = resolveClientProfileAndStatus(props);

  return {
    id: props.id,
    tenantId: props.tenantId?.trim() || 'acme-corp',
    clientId: props.clientId,
    clientSecretHash: props.clientSecretHash ?? null,
    previousSecretHash: props.previousSecretHash ?? null,
    secretGraceExpiresAt: props.secretGraceExpiresAt ?? null,
    clientName: props.clientName,
    clientType: props.clientType,
    clientProfile,
    allowedOrigins: [...props.allowedOrigins],
    redirectUris: [...(props.redirectUris || [])],
    allowedGrantTypes: grantTypeVOs,
    scopes: scopeVOs,
    isActive,
    status,
  };
}
