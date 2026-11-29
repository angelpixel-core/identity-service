import { useEffect, useState } from 'react';
import {
  M3AlertBanner,
  M3Button,
  M3TextField,
} from '../../../../../design-system/components/M3Primitives';
import {
  ClientBindingPreview,
  listClientBindingsPreview,
  listTenantOAuthClients,
  registerTenantOAuthClient,
  rotateTenantOAuthClientSecret,
  SafeOAuthClient,
  updateTenantOAuthClientStatus,
  validateClientOriginProbe,
} from '../../../data/tenant.api';
import { AuthSession } from '../../../../identity/domain/types';
import { requireWebEnv } from '../../../../../shared/config/web_runtime.config';
import {
  ClientOriginProbeSection,
  ClientRegistryItemCard,
  OneTimeSecretBanner,
} from './ClientRegistrySections';

export type { SafeOAuthClient };

interface OneTimeSecretNotice {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly secretGraceExpiresAt?: string | null;
  readonly actionLabel: string;
}

export interface ClientRegistryPanelProps {
  session: AuthSession;
  defaultOrigin?: string;
}

function splitTrimmedList(raw: string, separator: string | RegExp): string[] {
  return raw
    .split(separator)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Dynamic Client Registry, Lifecycle & Secret Rotation (US-03 / US-28).
 */
export function ClientRegistryPanel({ session, defaultOrigin }: ClientRegistryPanelProps) {
  const [clients, setClients] = useState<readonly SafeOAuthClient[]>([]);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [secretNotice, setSecretNotice] = useState<OneTimeSecretNotice | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [newName, setNewName] = useState('');
  const [newProfile, setNewProfile] = useState<'spa' | 'web' | 'native' | 'm2m'>('m2m');
  const [newOrigins, setNewOrigins] = useState('https://app.acme-corp.com');
  const [newRedirectUris, setNewRedirectUris] = useState('');
  const [newScopes, setNewScopes] = useState('identity:read');
  const [creating, setCreating] = useState(false);

  const [bindingsByClient, setBindingsByClient] = useState<
    Record<string, readonly ClientBindingPreview[]>
  >({});

  const [validateClientId, setValidateClientId] = useState('portal-web');
  const [validateOrigin, setValidateOrigin] = useState(() =>
    requireWebEnv('VITE_DEV_DEFAULT_ORIGIN', defaultOrigin)
  );
  const [validationResult, setValidationResult] = useState<unknown>(null);
  const [validationTrace, setValidationTrace] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);

  const loadClients = async () => {
    setLoading(true);
    setListError(null);
    try {
      setClients(await listTenantOAuthClients(session));
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Error de red cargando clientes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadClients();
  }, [session.token, session.tenantId]);

  const handleRegisterClient = async () => {
    if (!newName.trim()) {
      setListError('El nombre de la aplicación cliente es obligatorio.');
      return;
    }
    setCreating(true);
    setListError(null);
    setSecretNotice(null);
    setCopiedSecret(false);
    try {
      const created = await registerTenantOAuthClient(session, {
        clientName: newName.trim(),
        clientProfile: newProfile,
        allowedOrigins: splitTrimmedList(newOrigins, ','),
        redirectUris: splitTrimmedList(newRedirectUris, ','),
        scopes: splitTrimmedList(newScopes, /\s+/),
      });
      if (created.clientSecret && created.clientId) {
        setSecretNotice({
          clientId: created.clientId,
          clientSecret: created.clientSecret,
          actionLabel: 'Cliente confidencial registrado (copia única)',
        });
      }
      setNewName('');
      await loadClients();
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'No se pudo registrar el cliente');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (client: SafeOAuthClient) => {
    setActionBusyId(client.clientId);
    setListError(null);
    try {
      const nextStatus = client.isActive ? 'suspended' : 'active';
      await updateTenantOAuthClientStatus(session, client.clientId, nextStatus);
      await loadClients();
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'No se pudo actualizar el estado');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRotateSecret = async (client: SafeOAuthClient) => {
    setActionBusyId(client.clientId);
    setListError(null);
    setCopiedSecret(false);
    try {
      const rotated = await rotateTenantOAuthClientSecret(session, client.clientId, 300);
      if (rotated.clientSecret) {
        setSecretNotice({
          clientId: rotated.clientId ?? client.clientId,
          clientSecret: rotated.clientSecret,
          secretGraceExpiresAt: rotated.secretGraceExpiresAt,
          actionLabel: 'Secreto rotado con ventana de gracia dual (300s)',
        });
      }
      await loadClients();
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'No se pudo rotar el secreto');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCopySecret = async () => {
    if (!secretNotice?.clientSecret || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    await navigator.clipboard.writeText(secretNotice.clientSecret);
    setCopiedSecret(true);
  };

  const handleInspectBindings = async (clientId: string) => {
    const bindings = await listClientBindingsPreview(session, clientId);
    if (bindings) {
      setBindingsByClient((prev) => ({ ...prev, [clientId]: bindings }));
    }
  };

  const handleValidateOrigin = async () => {
    setValidating(true);
    try {
      const probe = await validateClientOriginProbe({
        clientId: validateClientId,
        origin: validateOrigin,
      });
      setValidationTrace(probe.traceparent);
      setValidationResult(probe.payload);
    } finally {
      setValidating(false);
    }
  };

  return (
    <div className="m3-stack">
      <div className="m3-panel-header">
        <div>
          <h2 className="m3-section-title" style={{ marginBottom: '0.25rem' }}>
            Dynamic Client Registry &amp; CORS (US-03)
          </h2>
          <p className="m3-workspace-subtitle">
            Listado en vivo desde <code>GET /api/v1/oauth2/clients</code> (sin secretos).
          </p>
        </div>
        <M3Button variant="outlined" onClick={loadClients} disabled={loading}>
          {loading ? 'Actualizando...' : 'Recargar Clientes'}
        </M3Button>
      </div>

      {listError && <M3AlertBanner severity="error" title="Error" message={listError} />}

      {secretNotice && (
        <OneTimeSecretBanner
          secretNotice={secretNotice}
          copiedSecret={copiedSecret}
          onCopySecret={handleCopySecret}
          onDismiss={() => setSecretNotice(null)}
        />
      )}

      <details className="m3-lab-details" data-testid="register-client-details">
        <summary>Registrar Nueva Aplicación Cliente (US-28)</summary>
        <div className="m3-stack" style={{ marginTop: '0.75rem' }}>
          <div className="m3-grid-2">
            <M3TextField
              id="new-client-name"
              label="Nombre de Aplicación"
              placeholder="Ej. Billing Worker M2M"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <div className="m3-field">
              <label className="m3-field__label" htmlFor="new-client-profile">
                Perfil de Cliente
              </label>
              <select
                id="new-client-profile"
                className="m3-field__input"
                value={newProfile}
                onChange={(e) =>
                  setNewProfile(e.target.value as 'spa' | 'web' | 'native' | 'm2m')
                }
              >
                <option value="m2m">m2m (Confidencial)</option>
                <option value="web">web (Confidencial)</option>
                <option value="spa">spa (Público PKCE)</option>
                <option value="native">native (Público PKCE)</option>
              </select>
            </div>
          </div>
          <div className="m3-grid-2">
            <M3TextField
              id="new-client-origins"
              label="Allowed Origins (coma)"
              value={newOrigins}
              onChange={(e) => setNewOrigins(e.target.value)}
            />
            <M3TextField
              id="new-client-scopes"
              label="Scopes (espacio)"
              value={newScopes}
              onChange={(e) => setNewScopes(e.target.value)}
            />
          </div>
          <M3TextField
            id="new-client-redirects"
            label="Redirect URIs (opcional, coma)"
            placeholder="https://app.acme-corp.com/callback"
            value={newRedirectUris}
            onChange={(e) => setNewRedirectUris(e.target.value)}
          />
          <div>
            <M3Button
              variant="filled"
              onClick={handleRegisterClient}
              disabled={creating}
              data-testid="register-client-submit"
            >
              {creating ? 'Registrando...' : 'Registrar Cliente'}
            </M3Button>
          </div>
        </div>
      </details>

      <div className="m3-stack" data-testid="client-registry-list">
        {clients.map((client) => (
          <ClientRegistryItemCard
            key={client.clientId}
            client={client}
            tenantId={session.tenantId}
            isBusy={actionBusyId === client.clientId}
            bindings={bindingsByClient[client.clientId]}
            onToggleStatus={handleToggleStatus}
            onRotateSecret={handleRotateSecret}
            onInspectBindings={handleInspectBindings}
          />
        ))}
      </div>

      <ClientOriginProbeSection
        validateClientId={validateClientId}
        validateOrigin={validateOrigin}
        validating={validating}
        validationResult={validationResult}
        validationTrace={validationTrace}
        onClientIdChange={setValidateClientId}
        onOriginChange={setValidateOrigin}
        onValidate={handleValidateOrigin}
      />
    </div>
  );
}
