import { WebAuthnCredential } from '@identity/domain/entities/webauthn_credential/entity';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { ResolveClientTenantContextQueryHandler } from '@identity/application/slices/clients/queries/resolve_client_tenant_context/handler';

export const WEBAUTHN_CHALLENGE_TTL_SECONDS = 300;

export interface PasskeySummaryDTO {
  readonly id: string;
  readonly credentialId: string;
  readonly deviceType: 'singleDevice' | 'multiDevice';
  readonly backedUp: boolean;
  readonly transports: readonly string[];
  readonly createdAt: string;
}

export function toPasskeySummaryDTO(cred: WebAuthnCredential): PasskeySummaryDTO {
  return {
    id: cred.getId(),
    credentialId: cred.getCredentialId(),
    deviceType: cred.getDeviceType(),
    backedUp: cred.isBackedUp(),
    transports: [...cred.getTransports()],
    createdAt: cred.getCreatedAt().toISOString(),
  };
}

export function defaultWebAuthnRpId(): string {
  return (process.env.WEBAUTHN_RP_ID || 'localhost').trim();
}

export function defaultWebAuthnOrigins(requestOrigin?: string): string[] {
  const configured = (process.env.WEBAUTHN_ORIGIN || 'http://localhost:3000').trim();
  const origins = [configured];
  if (requestOrigin && !origins.includes(requestOrigin)) {
    origins.push(requestOrigin);
  }
  return origins;
}

/**
 * Resuelve rpID y expectedOrigins para ceremonias WebAuthn de forma fail-closed:
 * prioriza binding client-tenant si hay clientId; de lo contrario valida el header Origin.
 */
export async function resolveWebAuthnRelyingParty(params: {
  tenantId: string;
  clientId?: string;
  origin?: string;
  ip?: string;
  resolveContextHandler?: ResolveClientTenantContextQueryHandler;
}): Promise<{ rpID: string; expectedOrigins: string[] }> {
  let rpID = defaultWebAuthnRpId();
  let expectedOrigins = defaultWebAuthnOrigins(params.origin);

  if (params.clientId && params.resolveContextHandler) {
    const resolved = await params.resolveContextHandler.execute({
      clientId: params.clientId,
      tenantId: params.tenantId,
      origin: params.origin,
      ip: params.ip,
    });
    if (resolved.customDomain) {
      rpID = resolved.customDomain;
    } else if (resolved.allowedCorsOrigins[0]) {
      rpID = new URL(resolved.allowedCorsOrigins[0]).hostname;
    }
    if (resolved.allowedCorsOrigins.length > 0) {
      expectedOrigins = [...resolved.allowedCorsOrigins];
    }
    return { rpID, expectedOrigins };
  }

  if (params.origin) {
    if (!URL.canParse(params.origin)) {
      throw new OAuth2AuthenticationError(
        'invalid_request',
        'Invalid origin URL for WebAuthn ceremony',
        400
      );
    }
    rpID = new URL(params.origin).hostname;
  }

  return { rpID, expectedOrigins };
}
