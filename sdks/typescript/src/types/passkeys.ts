import type { AuthContextParams } from './common';

export interface PasskeySummary {
  id: string;
  credentialId: string;
  deviceType: 'singleDevice' | 'multiDevice';
  backedUp: boolean;
  transports: string[];
  createdAt: string;
}

export interface ListPasskeysResponse {
  count: number;
  passkeys: PasskeySummary[];
}

/** Opciones WebAuthn devueltas por el servidor (se pasan tal cual al navegador). */
export type PasskeyCeremonyOptions = Record<string, unknown>;

export interface BeginPasskeyRegistrationParams extends AuthContextParams {
  email?: string;
  clientId?: string;
}

export interface VerifyPasskeyRegistrationParams extends AuthContextParams {
  /** Respuesta de `navigator.credentials.create()` serializada. */
  response: unknown;
  clientId?: string;
}

export interface RevokePasskeyParams extends AuthContextParams {
  id: string;
}

export interface RevokePasskeyResponse {
  revoked: boolean;
  id: string;
}

/** Login passwordless: solo requiere `x-tenant-id`, sin Bearer. */
export interface BeginPasskeyAuthenticationParams {
  tenantId: string;
  email?: string;
  clientId?: string;
}

export interface VerifyPasskeyAuthenticationParams {
  tenantId: string;
  /** Respuesta de `navigator.credentials.get()` serializada. */
  response: unknown;
  challenge?: string;
  clientId?: string;
}

export type PasskeyAuthenticationResult = Record<string, unknown>;
