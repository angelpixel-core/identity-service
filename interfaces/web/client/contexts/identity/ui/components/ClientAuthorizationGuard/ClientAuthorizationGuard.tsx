import React, { useState, useEffect, useCallback } from 'react';
import {
  ClientApiClient,
  ClientValidationError,
  ClientValidationResponse,
  defaultClientValidationApi,
} from '../../../data/client_validation.api';

export type { ClientApiClient, ClientValidationError, ClientValidationResponse };

export interface ClientAuthorizationGuardProps {
  clientId: string;
  currentOrigin?: string;
  apiClient?: ClientApiClient;
  children: React.ReactNode;
}

/**
 * ClientAuthorizationGuard
 * Protege vistas o componentes de cliente verificando que el client_id y el origen estén autorizados en el IdP.
 */
export function ClientAuthorizationGuard({
  clientId,
  currentOrigin,
  apiClient,
  children,
}: ClientAuthorizationGuardProps) {
  const [loading, setLoading] = useState<boolean>(true);
  const [authorized, setAuthorized] = useState<boolean>(false);
  const [error, setError] = useState<ClientValidationError | null>(null);

  const client = apiClient ?? defaultClientValidationApi;

  const performValidation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await client.validateOrigin({ clientId, origin: currentOrigin });
      setAuthorized(true);
    } catch (err: unknown) {
      const errorObj = typeof err === 'object' && err !== null ? (err as { status?: number; errorCode?: string; message?: string }) : {};
      setAuthorized(false);
      setError({
        status: errorObj.status,
        errorCode: errorObj.errorCode || 'client_authorization_error',
        message: (err instanceof Error ? err.message : errorObj.message) || 'Failed to authorize client application origin',
      });
    } finally {
      setLoading(false);
    }
  }, [client, clientId, currentOrigin]);

  useEffect(() => {
    performValidation();
  }, [performValidation]);

  if (loading) {
    return (
      <div role="status" aria-live="polite" className="client-auth-loading">
        <p>Verifying client authorization and origin...</p>
      </div>
    );
  }

  if (error || !authorized) {
    return (
      <div role="alert" className="client-auth-error" data-testid="client-auth-error">
        <h2>Client Application Access Denied</h2>
        {error?.errorCode && <p className="error-code">Error: {error.errorCode}</p>}
        {error?.message && <p className="error-message">{error.message}</p>}
        <button type="button" onClick={performValidation}>
          Retry Verification
        </button>
      </div>
    );
  }

  return <>{children}</>;
}

