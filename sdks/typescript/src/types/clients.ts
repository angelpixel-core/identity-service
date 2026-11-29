import type { AuthContextParams } from './common';

export type ClientType = 'confidential' | 'public';

export interface OAuth2ClientSummary {
  clientId: string;
  clientName: string;
  clientType: ClientType;
  tenantId?: string;
  allowedOrigins?: string[];
  redirectUris?: string[];
  allowedGrantTypes?: string[];
  scopes?: string[];
  status?: string;
  [key: string]: unknown;
}

export interface ListClientsResponse {
  clients?: OAuth2ClientSummary[];
  [key: string]: unknown;
}

export interface RegisterClientParams extends AuthContextParams {
  clientId: string;
  clientName: string;
  clientType: ClientType;
  clientProfile?: string;
  allowedOrigins?: string[];
  redirectUris?: string[];
  allowedGrantTypes?: string[];
  scopes?: string[];
  /** Solo operadores Root: tenant destino del registro. */
  targetTenantId?: string;
}

/** Respuesta de registro; `clientSecret` se muestra una única vez. */
export interface RegisterClientResponse extends OAuth2ClientSummary {
  clientSecret?: string;
}

export interface UpdateClientParams extends AuthContextParams {
  clientId: string;
  clientName?: string;
  allowedOrigins?: string[];
  redirectUris?: string[];
  allowedGrantTypes?: string[];
  scopes?: string[];
  status?: string;
}

export interface RotateClientSecretParams extends AuthContextParams {
  clientId: string;
  /** Ventana (s) en que el secreto anterior sigue siendo válido. Por defecto 0. */
  gracePeriodSeconds?: number;
}

export interface RotateClientSecretResponse {
  clientId: string;
  clientSecret: string;
  [key: string]: unknown;
}
