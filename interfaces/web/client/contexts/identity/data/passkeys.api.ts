import { apiRequest } from '../../../shared/api_client';
import { AuthSession } from '../domain/types';

export interface PasskeySummaryItem {
  readonly id: string;
  readonly credentialId: string;
  readonly deviceType: 'singleDevice' | 'multiDevice';
  readonly backedUp: boolean;
  readonly transports: readonly string[];
  readonly createdAt: string;
}

export function base64urlToUint8Array(base64url: string): Uint8Array {
  const padding = '='.repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function bufferToBase64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export interface PasskeyCredentialDescriptorJSON {
  id: string;
  type: PublicKeyCredentialType;
  transports?: AuthenticatorTransport[];
}

export interface PasskeyRequestOptionsJSON {
  challenge: string;
  timeout?: number;
  rpId?: string;
  allowCredentials?: PasskeyCredentialDescriptorJSON[];
  userVerification?: UserVerificationRequirement;
}

export interface PasskeyCreationOptionsJSON {
  challenge: string;
  rp: PublicKeyCredentialRpEntity;
  user: { id?: string; name: string; displayName: string };
  pubKeyCredParams?: PublicKeyCredentialParameters[];
  timeout?: number;
  excludeCredentials?: PasskeyCredentialDescriptorJSON[];
  authenticatorSelection?: AuthenticatorSelectionCriteria;
  attestation?: AttestationConveyancePreference;
}

function mapCredentialDescriptors(rawList: unknown): PublicKeyCredentialDescriptor[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((cred: PasskeyCredentialDescriptorJSON) => ({
    ...cred,
    id: base64urlToUint8Array(String(cred.id)) as unknown as BufferSource,
  }));
}

export function buildPasskeyRequestOptions(opts: PasskeyRequestOptionsJSON): PublicKeyCredentialRequestOptions {
  return {
    ...opts,
    challenge: base64urlToUint8Array(String(opts.challenge)) as unknown as BufferSource,
    allowCredentials: mapCredentialDescriptors(opts.allowCredentials),
  };
}

export function buildPasskeyCreationOptions(
  opts: PasskeyCreationOptionsJSON,
  fallbackUserId: string
): PublicKeyCredentialCreationOptions {
  return {
    ...opts,
    rp: opts.rp,
    pubKeyCredParams: Array.isArray(opts.pubKeyCredParams) ? opts.pubKeyCredParams : [],
    challenge: base64urlToUint8Array(String(opts.challenge)) as unknown as BufferSource,
    user: {
      ...opts.user,
      id: base64urlToUint8Array(String(opts.user?.id ?? fallbackUserId)) as unknown as BufferSource,
    },
    excludeCredentials: mapCredentialDescriptors(opts.excludeCredentials),
  };
}

export function serializeAssertionCredential(credential: PublicKeyCredential): Record<string, unknown> {
  const authResponse = credential.response as AuthenticatorAssertionResponse;
  return {
    id: credential.id,
    rawId: bufferToBase64url(credential.rawId),
    type: credential.type,
    response: {
      authenticatorData: bufferToBase64url(authResponse.authenticatorData),
      clientDataJSON: bufferToBase64url(authResponse.clientDataJSON),
      signature: bufferToBase64url(authResponse.signature),
      ...(authResponse.userHandle
        ? { userHandle: bufferToBase64url(authResponse.userHandle) }
        : {}),
    },
    clientExtensionResults: credential.getClientExtensionResults?.() ?? {},
  };
}

export function serializeAttestationCredential(credential: PublicKeyCredential): Record<string, unknown> {
  const attestation = credential.response as AuthenticatorAttestationResponse;
  return {
    id: credential.id,
    rawId: bufferToBase64url(credential.rawId),
    type: credential.type,
    response: {
      clientDataJSON: bufferToBase64url(attestation.clientDataJSON),
      attestationObject: bufferToBase64url(attestation.attestationObject),
      transports:
        typeof attestation.getTransports === 'function' ? attestation.getTransports() : [],
    },
    clientExtensionResults: credential.getClientExtensionResults?.() ?? {},
  };
}

export async function requestPasskeyLoginOptions(params: {
  tenantId: string;
  email?: string;
  clientId?: string;
}): Promise<PasskeyRequestOptionsJSON> {
  const res = await apiRequest<PasskeyRequestOptionsJSON & { message?: string; error?: string }>(
    '/api/v1/auth/passkeys/login/options',
    {
      method: 'POST',
      tenantId: params.tenantId,
      body: {
        ...(params.email ? { email: params.email } : {}),
        ...(params.clientId ? { clientId: params.clientId } : {}),
      },
    }
  );
  if (!res.ok) {
    throw new Error(res.data?.message ?? res.data?.error ?? 'No se pudo iniciar login con Passkey');
  }
  return res.data;
}

export async function verifyPasskeyLogin(params: {
  tenantId: string;
  clientId?: string;
  challenge: string;
  response: Record<string, unknown>;
}): Promise<AuthSession> {
  const res = await apiRequest<AuthSession & { message?: string; error?: string }>(
    '/api/v1/auth/passkeys/login/verify',
    {
      method: 'POST',
      tenantId: params.tenantId,
      body: {
        ...(params.clientId ? { clientId: params.clientId } : {}),
        challenge: params.challenge,
        response: params.response,
      },
    }
  );
  if (!res.ok) {
    throw new Error(res.data?.message ?? res.data?.error ?? 'Fallo al verificar Passkey');
  }
  return res.data;
}

export async function listRegisteredPasskeys(
  session: Pick<AuthSession, 'token' | 'tenantId'>
): Promise<readonly PasskeySummaryItem[]> {
  const res = await apiRequest<{ passkeys?: PasskeySummaryItem[] }>('/api/v1/auth/passkeys', {
    token: session.token,
    tenantId: session.tenantId,
  });
  if (!res.ok) {
    return [];
  }
  return Array.isArray(res.data?.passkeys) ? res.data.passkeys : [];
}

export async function requestPasskeyRegistrationOptions(
  session: Pick<AuthSession, 'token' | 'tenantId' | 'email'>,
  clientId?: string
): Promise<PasskeyCreationOptionsJSON> {
  const res = await apiRequest<PasskeyCreationOptionsJSON & { message?: string; error?: string }>(
    '/api/v1/auth/passkeys/register/options',
    {
      method: 'POST',
      token: session.token,
      tenantId: session.tenantId,
      body: {
        email: session.email,
        ...(clientId ? { clientId } : {}),
      },
    }
  );
  if (!res.ok) {
    throw new Error(res.data?.message ?? res.data?.error ?? 'Error iniciando registro Passkey');
  }
  return res.data;
}

export async function verifyPasskeyRegistration(
  session: Pick<AuthSession, 'token' | 'tenantId'>,
  params: { clientId?: string; response: Record<string, unknown> }
): Promise<PasskeySummaryItem> {
  const res = await apiRequest<PasskeySummaryItem & { message?: string; error?: string }>(
    '/api/v1/auth/passkeys/register/verify',
    {
      method: 'POST',
      token: session.token,
      tenantId: session.tenantId,
      body: {
        ...(params.clientId ? { clientId: params.clientId } : {}),
        response: params.response,
      },
    }
  );
  if (!res.ok) {
    throw new Error(res.data?.message ?? res.data?.error ?? 'Verificación WebAuthn fallida');
  }
  return res.data;
}

export async function revokeRegisteredPasskey(
  session: Pick<AuthSession, 'token' | 'tenantId'>,
  id: string
): Promise<void> {
  const res = await apiRequest<{ message?: string; error?: string }>(
    `/api/v1/auth/passkeys/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      token: session.token,
      tenantId: session.tenantId,
    }
  );
  if (!res.ok) {
    throw new Error(res.data?.message ?? res.data?.error ?? 'No se pudo revocar la Passkey');
  }
}
