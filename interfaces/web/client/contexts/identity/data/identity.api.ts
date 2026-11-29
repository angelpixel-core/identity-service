import { AuthSession, LoginCredentials, RegisterCredentials, UserProfile } from '../domain/types';
import { apiRequest } from '../../../shared/api.client';

/**
 * Puerto secundario en frontend: AuthApiClient
 * Desacopla los componentes visuales de la implementación HTTP subyacente.
 */
export interface AuthApiClient {
  register(credentials: RegisterCredentials): Promise<AuthSession>;
  login?(credentials: LoginCredentials): Promise<AuthSession>;
  getProfile?(session: Pick<AuthSession, 'token' | 'tenantId'>): Promise<UserProfile>;
}

/**
 * Adaptador de infraestructura web basado en shared/api_client (con propagación W3C).
 */
export class DefaultAuthApiClient implements AuthApiClient {
  constructor(private readonly baseUrl: string = '/api/v1') {}

  public async register(credentials: RegisterCredentials): Promise<AuthSession> {
    const response = await apiRequest<AuthSession & { message?: string; error?: string }>(
      `${this.baseUrl}/auth/register`,
      {
        method: 'POST',
        tenantId: credentials.tenantId,
        body: {
          email: credentials.email,
          password: credentials.password,
          ...(credentials.phone ? { phone: credentials.phone } : {}),
        },
      }
    );

    if (!response.ok) {
      throw new Error(
        response.data?.message || response.data?.error || 'Failed to register account'
      );
    }

    return response.data;
  }

  public async login(credentials: LoginCredentials): Promise<AuthSession> {
    const response = await apiRequest<AuthSession & { message?: string; error?: string }>(
      `${this.baseUrl}/auth/login`,
      {
        method: 'POST',
        tenantId: credentials.tenantId,
        body: {
          email: credentials.email,
          password: credentials.password,
        },
      }
    );

    if (!response.ok) {
      throw new Error(response.data?.message || response.data?.error || 'Failed to sign in');
    }

    return response.data;
  }

  public async getProfile(session: Pick<AuthSession, 'token' | 'tenantId'>): Promise<UserProfile> {
    const response = await apiRequest<UserProfile & { error?: string }>(`${this.baseUrl}/auth/me`, {
      method: 'GET',
      token: session.token,
      tenantId: session.tenantId,
    });

    if (!response.ok) {
      throw new Error(response.data?.error || 'Failed to fetch profile');
    }

    return response.data;
  }
}
