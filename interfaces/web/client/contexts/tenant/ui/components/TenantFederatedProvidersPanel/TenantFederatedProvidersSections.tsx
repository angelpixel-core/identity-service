import { AuthSession } from '../../../../identity/domain/types';
import {
  M3Button,
  M3Chip,
  M3TextField,
} from '../../../../../design-system/components/M3Primitives';
import { SafeTenantFederatedProviderItem } from '../../../data/tenant.api';

export function canManageFederatedProviders(
  session: AuthSession,
  allowTenantSwitch: boolean
): boolean {
  if (allowTenantSwitch) return true;
  return Boolean(
    session.roles?.some(
      (role) => role === 'tenant_admin' || role === 'admin' || role === 'system:superadmin'
    )
  );
}

export function TenantProviderRegistrationCard({
  providerKey,
  displayName,
  protocol,
  issuerUrl,
  clientId,
  clientSecret,
  scopesText,
  submitting,
  onProviderKeyChange,
  onDisplayNameChange,
  onProtocolChange,
  onIssuerUrlChange,
  onClientIdChange,
  onClientSecretChange,
  onScopesTextChange,
  onSubmit,
}: {
  providerKey: string;
  displayName: string;
  protocol: 'oidc' | 'oauth2';
  issuerUrl: string;
  clientId: string;
  clientSecret: string;
  scopesText: string;
  submitting: boolean;
  onProviderKeyChange: (val: string) => void;
  onDisplayNameChange: (val: string) => void;
  onProtocolChange: (val: 'oidc' | 'oauth2') => void;
  onIssuerUrlChange: (val: string) => void;
  onClientIdChange: (val: string) => void;
  onClientSecretChange: (val: string) => void;
  onScopesTextChange: (val: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="m3-card m3-card--tonal" style={{ padding: '1rem' }}>
      <h3 style={{ fontSize: '0.95rem', marginBottom: '0.75rem' }}>
        Registrar / Actualizar Proveedor IdP
      </h3>
      <div className="m3-grid-2">
        <M3TextField
          id="idp-provider-key"
          label="Provider Key (slug)"
          value={providerKey}
          onChange={(e) => onProviderKeyChange(e.target.value)}
        />
        <M3TextField
          id="idp-display-name"
          label="Nombre Visible"
          value={displayName}
          onChange={(e) => onDisplayNameChange(e.target.value)}
        />
        <div className="m3-field">
          <label className="m3-field__label" htmlFor="idp-protocol">
            Protocolo
          </label>
          <select
            id="idp-protocol"
            className="m3-field__input"
            value={protocol}
            onChange={(e) => onProtocolChange(e.target.value as 'oidc' | 'oauth2')}
          >
            <option value="oidc">oidc (OpenID Connect)</option>
            <option value="oauth2">oauth2 (OAuth 2.0)</option>
          </select>
        </div>
        <M3TextField
          id="idp-issuer-url"
          label="Issuer URL (HTTPS)"
          value={issuerUrl}
          onChange={(e) => onIssuerUrlChange(e.target.value)}
        />
        <M3TextField
          id="idp-client-id"
          label="Client ID"
          value={clientId}
          onChange={(e) => onClientIdChange(e.target.value)}
        />
        <M3TextField
          id="idp-client-secret"
          label="Client Secret"
          type="password"
          placeholder="Cifrado AES-256-GCM en reposo"
          value={clientSecret}
          onChange={(e) => onClientSecretChange(e.target.value)}
        />
      </div>
      <div style={{ marginTop: '0.75rem' }}>
        <M3TextField
          id="idp-scopes"
          label="Scopes (espacio)"
          value={scopesText}
          onChange={(e) => onScopesTextChange(e.target.value)}
        />
      </div>
      <div style={{ marginTop: '0.75rem' }}>
        <M3Button
          variant="filled"
          onClick={onSubmit}
          disabled={submitting}
          data-testid="idp-register-submit"
        >
          {submitting ? 'Guardando...' : 'Registrar Proveedor IdP'}
        </M3Button>
      </div>
    </div>
  );
}

export function TenantProviderList({
  providers,
  targetTenantId,
  canManage,
  onRemove,
}: {
  providers: readonly SafeTenantFederatedProviderItem[];
  targetTenantId: string;
  canManage: boolean;
  onRemove: (providerKey: string) => void;
}) {
  return (
    <div className="m3-stack" data-testid="idp-providers-list">
      {providers.length === 0 ? (
        <p className="m3-workspace-subtitle">
          Sin proveedores federados personalizados para <code>{targetTenantId}</code>.
        </p>
      ) : (
        providers.map((item) => (
          <div key={item.id} className="m3-card m3-card--outlined" style={{ padding: '1rem' }}>
            <div className="m3-panel-header">
              <div>
                <strong>{item.displayName}</strong> <code>({item.providerKey})</code>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <M3Chip label={item.protocol.toUpperCase()} tone="primary" />
                <M3Chip
                  label={item.hasClientSecret ? 'Secret: AES-256-GCM (hidden)' : 'No Secret'}
                  tone="success"
                />
                {canManage && (
                  <M3Button
                    variant="outlined"
                    onClick={() => onRemove(item.providerKey)}
                    data-testid={`idp-remove-${item.providerKey}`}
                  >
                    Eliminar
                  </M3Button>
                )}
              </div>
            </div>
            <p className="m3-workspace-subtitle" style={{ marginTop: '0.35rem' }}>
              Issuer: <code>{item.issuerUrl}</code> · Client ID: <code>{item.clientId}</code>
            </p>
          </div>
        ))
      )}
    </div>
  );
}
