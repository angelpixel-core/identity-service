import { useEffect, useState } from 'react';
import {
  M3AlertBanner,
  M3Button,
  M3TextField,
} from '../../../../../design-system/components/M3Primitives';
import {
  deleteTenantFederatedProvider,
  listTenantFederatedProviders,
  registerTenantFederatedProvider,
  SafeTenantFederatedProviderItem,
} from '../../../data/tenant.api';
import { AuthSession } from '../../../../identity/domain/types';
import {
  canManageFederatedProviders,
  TenantProviderList,
  TenantProviderRegistrationCard,
} from './TenantFederatedProvidersSections';

export type { SafeTenantFederatedProviderItem };

export interface TenantFederatedProvidersPanelProps {
  readonly session: AuthSession;
  readonly allowTenantSwitch?: boolean;
}

/**
 * Panel M3 de Proveedores Federados por Tenant (US-33).
 * Reutilizado en /tenant (scoped) y /platform (cross-tenant para system:superadmin).
 */
export function TenantFederatedProvidersPanel({
  session,
  allowTenantSwitch = false,
}: TenantFederatedProvidersPanelProps) {
  const [targetTenantId, setTargetTenantId] = useState(
    allowTenantSwitch ? 'acme-corp' : session.tenantId
  );
  const [providers, setProviders] = useState<readonly SafeTenantFederatedProviderItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [providerKey, setProviderKey] = useState('okta-corp');
  const [displayName, setDisplayName] = useState('Okta Corporate');
  const [protocol, setProtocol] = useState<'oidc' | 'oauth2'>('oidc');
  const [issuerUrl, setIssuerUrl] = useState('https://acme.okta.com/oauth2/default');
  const [clientId, setClientId] = useState('okta-b2b-client-01');
  const [clientSecret, setClientSecret] = useState('');
  const [scopesText, setScopesText] = useState('openid email profile');

  const canManage = canManageFederatedProviders(session, allowTenantSwitch);

  const loadProviders = async (tenantToLoad = targetTenantId) => {
    const normalized = tenantToLoad.trim() || session.tenantId;
    setLoading(true);
    setError(null);
    try {
      setProviders(await listTenantFederatedProviders(session, normalized));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando proveedores federados');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProviders(targetTenantId);
  }, [session.token, session.tenantId]);

  const handleRegister = async () => {
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    const normalized = targetTenantId.trim() || session.tenantId;
    const scopes = scopesText
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const created = await registerTenantFederatedProvider(session, normalized, {
        providerKey: providerKey.trim(),
        displayName: displayName.trim(),
        protocol,
        issuerUrl: issuerUrl.trim(),
        clientId: clientId.trim(),
        clientSecret: clientSecret.trim() || undefined,
        scopes,
      });
      setClientSecret('');
      setSuccessMsg(`Proveedor "${created.providerKey}" guardado con secreto cifrado AES-256-GCM.`);
      await loadProviders(normalized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando proveedor federado');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (key: string) => {
    setError(null);
    setSuccessMsg(null);
    const normalized = targetTenantId.trim() || session.tenantId;
    try {
      await deleteTenantFederatedProvider(session, normalized, key);
      setSuccessMsg(`Proveedor "${key}" eliminado de ${normalized}.`);
      await loadProviders(normalized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando proveedor federado');
    }
  };

  return (
    <div className="m3-stack" data-testid="tenant-federated-providers-panel">
      <div className="m3-panel-header">
        <div>
          <h2 className="m3-section-title" style={{ marginBottom: '0.25rem' }}>
            Proveedores Federados (IdP) por Tenant (US-33)
          </h2>
          <p className="m3-workspace-subtitle">
            Registro aislado por RLS de proveedores OIDC/OAuth2 (Okta, LinkedIn, Slack) con{' '}
            <code>client_secret</code> cifrado AES-256-GCM.
          </p>
        </div>
        <M3Button variant="outlined" onClick={() => loadProviders(targetTenantId)} disabled={loading}>
          {loading ? 'Cargando...' : 'Actualizar IdPs'}
        </M3Button>
      </div>

      {allowTenantSwitch && (
        <div style={{ maxWidth: '360px' }}>
          <M3TextField
            id="idp-target-tenant"
            label="Tenant Objetivo"
            value={targetTenantId}
            onChange={(e) => setTargetTenantId(e.target.value)}
          />
        </div>
      )}

      {!canManage && (
        <M3AlertBanner
          severity="info"
          title="Modo solo lectura"
          message="Solo tenant_admin o system:superadmin pueden registrar o eliminar proveedores federados."
          testId="idp-readonly-banner"
        />
      )}

      {error && (
        <M3AlertBanner severity="error" title="Error en Proveedores IdP" message={error} testId="idp-error-banner" />
      )}

      {successMsg && (
        <M3AlertBanner severity="success" title="Operación IdP Completada" message={successMsg} testId="idp-success-banner" />
      )}

      {canManage && (
        <TenantProviderRegistrationCard
          providerKey={providerKey}
          displayName={displayName}
          protocol={protocol}
          issuerUrl={issuerUrl}
          clientId={clientId}
          clientSecret={clientSecret}
          scopesText={scopesText}
          submitting={submitting}
          onProviderKeyChange={setProviderKey}
          onDisplayNameChange={setDisplayName}
          onProtocolChange={setProtocol}
          onIssuerUrlChange={setIssuerUrl}
          onClientIdChange={setClientId}
          onClientSecretChange={setClientSecret}
          onScopesTextChange={setScopesText}
          onSubmit={handleRegister}
        />
      )}

      <TenantProviderList
        providers={providers}
        targetTenantId={targetTenantId}
        canManage={canManage}
        onRemove={handleRemove}
      />
    </div>
  );
}
