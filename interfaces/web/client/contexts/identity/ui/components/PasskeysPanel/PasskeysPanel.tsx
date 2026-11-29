import { useEffect, useState } from 'react';
import {
  M3AlertBanner,
  M3Button,
  M3Chip,
} from '../../../../../design-system/components/M3Primitives';
import {
  buildPasskeyCreationOptions,
  listRegisteredPasskeys,
  PasskeySummaryItem,
  requestPasskeyRegistrationOptions,
  revokeRegisteredPasskey,
  serializeAttestationCredential,
  verifyPasskeyRegistration,
} from '../../../data/passkeys.api';
import { AuthSession } from '../../../domain/types';

export type { PasskeySummaryItem };

export interface PasskeysPanelProps {
  readonly session: AuthSession;
  readonly clientId?: string;
}

/**
 * Panel de Passkeys (WebAuthn / FIDO2) en /auth -> Cuenta (US-35).
 */
export function PasskeysPanel({ session, clientId }: PasskeysPanelProps) {
  const [passkeys, setPasskeys] = useState<readonly PasskeySummaryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadPasskeys = async () => {
    setLoading(true);
    try {
      setPasskeys(await listRegisteredPasskeys(session));
    } catch {
      // ignore initial fetch error in offline/mocked environments
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPasskeys();
  }, [session.token, session.tenantId]);

  const handleRegisterPasskey = async () => {
    setError(null);
    setSuccess(null);

    if (typeof navigator === 'undefined' || !navigator.credentials?.create) {
      setError('WebAuthn / Passkeys no está soportado en este navegador.');
      return;
    }

    setRegistering(true);
    try {
      const opts = await requestPasskeyRegistrationOptions(session, clientId);
      const credential = (await navigator.credentials.create({
        publicKey: buildPasskeyCreationOptions(opts, session.userId),
      })) as PublicKeyCredential | null;

      if (!credential) {
        setError('Registro de Passkey cancelado por el usuario.');
        return;
      }

      await verifyPasskeyRegistration(session, {
        clientId,
        response: serializeAttestationCredential(credential),
      });

      setSuccess('Passkey biométrica registrada correctamente.');
      await loadPasskeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error registrando Passkey');
    } finally {
      setRegistering(false);
    }
  };

  const handleRevoke = async (id: string) => {
    setError(null);
    try {
      await revokeRegisteredPasskey(session, id);
      await loadPasskeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo revocar la Passkey');
    }
  };

  return (
    <div
      className="m3-card m3-card--outlined"
      style={{ padding: '1rem', marginTop: '1rem' }}
      data-testid="passkeys-panel"
    >
      <div className="m3-row-between" style={{ marginBottom: '0.75rem' }}>
        <div>
          <h3 style={{ fontSize: '0.95rem', marginBottom: '0.2rem' }}>
            Passkeys / Biometría (WebAuthn FIDO2)
          </h3>
          <p className="m3-workspace-subtitle">
            Credenciales públicas vinculadas a tu cuenta (cero biometría almacenada).
          </p>
        </div>
        <M3Button
          variant="tonal"
          onClick={handleRegisterPasskey}
          disabled={registering}
          data-testid="register-passkey-btn"
        >
          {registering ? 'Registrando...' : 'Registrar Passkey / Biometría'}
        </M3Button>
      </div>

      {error && (
        <M3AlertBanner
          severity="error"
          title="Error Passkey"
          message={error}
          testId="passkeys-error"
        />
      )}
      {success && (
        <M3AlertBanner
          severity="success"
          title="Passkey Activa"
          message={success}
          testId="passkeys-success"
        />
      )}

      <div className="m3-stack" data-testid="passkeys-list" style={{ marginTop: '0.5rem' }}>
        {loading && passkeys.length === 0 ? (
          <span className="m3-workspace-subtitle">Cargando credenciales...</span>
        ) : passkeys.length === 0 ? (
          <span className="m3-workspace-subtitle">No tienes Passkeys registradas aún.</span>
        ) : (
          passkeys.map((pk) => (
            <div key={pk.id} className="m3-row-between" style={{ padding: '0.4rem 0' }}>
              <div className="m3-cluster">
                <M3Chip label={pk.deviceType} tone="primary" />
                {pk.backedUp && <M3Chip label="Backed up" tone="success" />}
                <code>{pk.credentialId.slice(0, 16)}...</code>
              </div>
              <M3Button
                variant="text"
                onClick={() => handleRevoke(pk.id)}
                data-testid={`revoke-passkey-${pk.id}`}
              >
                Revocar
              </M3Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
