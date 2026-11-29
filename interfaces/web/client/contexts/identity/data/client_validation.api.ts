import { apiRequest } from '../../../shared/api.client';

export interface ClientValidationResponse {
  authorized: boolean;
  clientId: string;
  clientType: 'confidential' | 'public';
}

export interface ClientValidationError {
  status?: number;
  errorCode?: string;
  message?: string;
}

export interface ClientApiClient {
  validateOrigin: (params: { clientId: string; origin?: string }) => Promise<ClientValidationResponse>;
}

/**
 * Valida contra el IdP que el client_id y el origen actual están autorizados.
 */
export async function validateClientOriginRequest({
  clientId,
  origin,
}: {
  clientId: string;
  origin?: string;
}): Promise<ClientValidationResponse> {
  const targetOrigin = origin || (typeof window !== 'undefined' ? window.location.origin : '');
  const response = await apiRequest<ClientValidationResponse & { error?: string; message?: string }>(
    '/api/v1/oauth2/clients/validate',
    {
      method: 'POST',
      headers: targetOrigin ? { Origin: targetOrigin } : undefined,
      body: { clientId },
    }
  );

  if (!response.ok) {
    throw {
      status: response.status,
      errorCode: response.data?.error || 'client_authorization_failed',
      message: response.data?.message || 'Client authorization failed',
    };
  }

  return response.data;
}

export const defaultClientValidationApi: ClientApiClient = {
  validateOrigin: validateClientOriginRequest,
};
