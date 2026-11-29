import { useState, FormEvent, ChangeEvent } from 'react';
import { AuthApiClient, DefaultAuthApiClient } from '../../../data/identity.api';
import {
  buildPasskeyRequestOptions,
  requestPasskeyLoginOptions,
  serializeAssertionCredential,
  verifyPasskeyLogin,
} from '../../../data/passkeys.api';
import { AuthSession } from '../../../domain/types';

export interface LoginFormProps {
  readonly apiClient?: AuthApiClient;
  readonly onSuccess?: (session: AuthSession) => void;
  readonly defaultTenantId?: string;
  readonly disabled?: boolean;
  readonly passkeysEnabled?: boolean;
  readonly clientId?: string;
}

/**
 * Formulario de inicio de sesión con email/contraseña y Passkey WebAuthn (US-32 / US-36).
 */
export function LoginForm({
  apiClient = new DefaultAuthApiClient(),
  onSuccess,
  defaultTenantId = '',
  disabled = false,
  passkeysEnabled = false,
  clientId,
}: LoginFormProps) {
  const [tenantId, setTenantId] = useState<string>(defaultTenantId);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (disabled || !apiClient.login) return;
    setError(null);

    if (!email.trim() || !password) {
      setError('Email and password are required');
      return;
    }

    setIsLoading(true);
    try {
      const session = await apiClient.login({ tenantId, email, password });
      onSuccess?.(session);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to sign in');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setError(null);
    if (typeof navigator === 'undefined' || !navigator.credentials?.get) {
      setError('WebAuthn / Passkeys no está soportado en este navegador.');
      return;
    }

    setIsLoading(true);
    try {
      const opts = await requestPasskeyLoginOptions({
        tenantId,
        email: email.trim() || undefined,
        clientId,
      });
      const assertion = (await navigator.credentials.get({
        publicKey: buildPasskeyRequestOptions(opts),
      })) as PublicKeyCredential | null;

      if (!assertion) {
        setError('Autenticación con Passkey cancelada.');
        return;
      }

      const session = await verifyPasskeyLogin({
        tenantId,
        clientId,
        challenge: String(opts.challenge),
        response: serializeAssertionCredential(assertion),
      });
      onSuccess?.(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error autenticando con Passkey');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate data-testid="login-form">
      <div>
        <label htmlFor="login-tenant-input">Tenant ID</label>
        <input
          id="login-tenant-input"
          type="text"
          value={tenantId}
          disabled={disabled}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setTenantId(e.target.value)}
          required
        />
      </div>

      <div>
        <label htmlFor="login-email-input">Email</label>
        <input
          id="login-email-input"
          type="email"
          value={email}
          disabled={disabled}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
          required
        />
      </div>

      {!disabled && (
        <div>
          <label htmlFor="login-password-input">Password</label>
          <input
            id="login-password-input"
            type="password"
            value={password}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
            required
          />
        </div>
      )}

      {error && (
        <div role="alert" style={{ color: 'red' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
        {!disabled && (
          <button type="submit" disabled={isLoading} data-testid="login-submit-btn">
            {isLoading ? 'Signing in...' : 'Sign In'}
          </button>
        )}

        {passkeysEnabled && (
          <button
            type="button"
            disabled={isLoading}
            onClick={handlePasskeyLogin}
            data-testid="passkey-login-btn"
          >
            Iniciar sesión con Passkey
          </button>
        )}
      </div>
    </form>
  );
}
