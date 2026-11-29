import {
  M3AlertBanner,
  M3Button,
  M3Chip,
  M3JsonViewer,
  M3TextField,
} from '../../../../../design-system/components/M3Primitives';
import { AuthConfigInspectionResult, KycMinLevel, TenantPolicyDTO } from '../../../data/tenant.api';

export function TenantPolicyHeaderBar({
  policy,
  testIdPrefix,
  loading,
  onReload,
}: {
  policy: TenantPolicyDTO | null;
  testIdPrefix: string;
  loading: boolean;
  onReload: () => void;
}) {
  return (
    <div className="m3-row-between">
      <div className="m3-cluster">
        <M3Chip
          label={policy?.isDefault ? 'Default' : 'Personalizada'}
          tone={policy?.isDefault ? 'neutral' : 'primary'}
          testId={`${testIdPrefix}-origin-chip`}
        />
        {policy && (
          <span className="m3-workspace-subtitle">
            Actualizada por <strong>{policy.updatedBy}</strong> ({policy.updatedAt})
          </span>
        )}
      </div>
      <M3Button
        variant="outlined"
        onClick={onReload}
        disabled={loading}
        data-testid={`${testIdPrefix}-reload-btn`}
      >
        {loading ? 'Cargando...' : 'Recargar Política'}
      </M3Button>
    </div>
  );
}

export function TenantPolicyFieldsGrid({
  testIdPrefix,
  readOnly,
  phoneRequired,
  kycRequired,
  kycMinLevel,
  allowPassword,
  allowPasskeys,
  allowFederatedOidc,
  onPhoneRequiredChange,
  onKycRequiredChange,
  onKycMinLevelChange,
  onAllowPasswordChange,
  onAllowPasskeysChange,
  onAllowFederatedOidcChange,
}: {
  testIdPrefix: string;
  readOnly: boolean;
  phoneRequired: boolean;
  kycRequired: boolean;
  kycMinLevel: KycMinLevel;
  allowPassword: boolean;
  allowPasskeys: boolean;
  allowFederatedOidc: boolean;
  onPhoneRequiredChange: (val: boolean) => void;
  onKycRequiredChange: (val: boolean) => void;
  onKycMinLevelChange: (val: KycMinLevel) => void;
  onAllowPasswordChange: (val: boolean) => void;
  onAllowPasskeysChange: (val: boolean) => void;
  onAllowFederatedOidcChange: (val: boolean) => void;
}) {
  const labelStyle = { cursor: readOnly ? 'not-allowed' : 'pointer' };

  return (
    <div className="m3-grid-2">
      <div className="m3-card m3-card--outlined" style={{ padding: '1rem' }}>
        <h3 style={{ fontSize: '0.95rem', marginBottom: '0.75rem' }}>
          Atributos Requeridos &amp; KYC
        </h3>
        <div className="m3-stack">
          <label className="m3-cluster" style={labelStyle}>
            <input
              type="checkbox"
              checked={phoneRequired}
              disabled={readOnly}
              onChange={(e) => onPhoneRequiredChange(e.target.checked)}
              data-testid={`${testIdPrefix}-phone-checkbox`}
            />
            <span>Requerir teléfono en registro / onboarding</span>
          </label>

          <label className="m3-cluster" style={labelStyle}>
            <input
              type="checkbox"
              checked={kycRequired}
              disabled={readOnly}
              onChange={(e) => onKycRequiredChange(e.target.checked)}
              data-testid={`${testIdPrefix}-kyc-required-checkbox`}
            />
            <span>Exigir verificación KYC</span>
          </label>

          <div className="m3-field">
            <label htmlFor={`${testIdPrefix}-kyc-level`} className="m3-field__label">
              Nivel mínimo KYC
            </label>
            <select
              id={`${testIdPrefix}-kyc-level`}
              className="m3-field__input"
              value={kycMinLevel}
              disabled={readOnly}
              onChange={(e) => onKycMinLevelChange(e.target.value as KycMinLevel)}
              data-testid={`${testIdPrefix}-kyc-level-select`}
            >
              <option value="basic">basic</option>
              <option value="biometric_liveness">biometric_liveness</option>
            </select>
          </div>
        </div>
      </div>

      <div className="m3-card m3-card--outlined" style={{ padding: '1rem' }}>
        <h3 style={{ fontSize: '0.95rem', marginBottom: '0.75rem' }}>
          Métodos de Autenticación Permitidos
        </h3>
        <div className="m3-stack">
          <label className="m3-cluster" style={labelStyle}>
            <input
              type="checkbox"
              checked={allowPassword}
              disabled={readOnly}
              onChange={(e) => onAllowPasswordChange(e.target.checked)}
              data-testid={`${testIdPrefix}-auth-password-checkbox`}
            />
            <span>Password (credenciales locales)</span>
          </label>

          <label className="m3-cluster" style={labelStyle}>
            <input
              type="checkbox"
              checked={allowPasskeys}
              disabled={readOnly}
              onChange={(e) => onAllowPasskeysChange(e.target.checked)}
              data-testid={`${testIdPrefix}-auth-passkeys-checkbox`}
            />
            <span>Passkeys / WebAuthn</span>
          </label>

          <label className="m3-cluster" style={labelStyle}>
            <input
              type="checkbox"
              checked={allowFederatedOidc}
              disabled={readOnly}
              onChange={(e) => onAllowFederatedOidcChange(e.target.checked)}
              data-testid={`${testIdPrefix}-auth-federated-checkbox`}
            />
            <span>OIDC Federado (Google / Microsoft)</span>
          </label>
        </div>
      </div>
    </div>
  );
}

export function TenantAuthConfigInspector({
  tenantId,
  inspectClientId,
  inspecting,
  inspectError,
  inspectResult,
  onClientIdChange,
  onInspect,
}: {
  tenantId: string;
  inspectClientId: string;
  inspecting: boolean;
  inspectError: string | null;
  inspectResult: AuthConfigInspectionResult | null;
  onClientIdChange: (val: string) => void;
  onInspect: () => void;
}) {
  return (
    <div className="m3-card m3-card--outlined" style={{ padding: '1rem' }} data-testid="public-auth-config-inspector">
      <div className="m3-panel-header">
        <div>
          <h3 style={{ fontSize: '0.95rem', marginBottom: '0.25rem' }}>
            Inspector Público <code>/api/v1/auth/config</code> (US-31)
          </h3>
          <p className="m3-workspace-subtitle">
            Verifica en vivo la proyección pública sin secretos, cabeceras <code>ETag</code> y{' '}
            <code>Cache-Control</code> para <strong>{tenantId}</strong>.
          </p>
        </div>
        <M3Button
          variant="outlined"
          onClick={onInspect}
          disabled={inspecting}
          data-testid="public-auth-config-inspect-btn"
        >
          {inspecting ? 'Consultando...' : 'Consultar /api/v1/auth/config'}
        </M3Button>
      </div>

      <div style={{ marginTop: '0.75rem', maxWidth: '360px' }}>
        <M3TextField
          id="public-auth-config-client-id"
          label="Client ID"
          value={inspectClientId}
          onChange={(e) => onClientIdChange(e.target.value)}
        />
      </div>

      {inspectError && (
        <div style={{ marginTop: '0.75rem' }}>
          <M3AlertBanner
            severity="error"
            title="Error en /api/v1/auth/config"
            message={inspectError}
            testId="public-auth-config-error"
          />
        </div>
      )}

      {inspectResult && (
        <div className="m3-stack" style={{ marginTop: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <M3Chip label={`HTTP ${inspectResult.status}`} tone="success" />
            <M3Chip
              label={`ETag: ${inspectResult.etag ?? '—'}`}
              tone="primary"
              testId="public-auth-config-etag-chip"
            />
            <M3Chip
              label={`Cache-Control: ${inspectResult.cacheControl ?? '—'}`}
              tone="neutral"
            />
          </div>
          <M3JsonViewer
            title="PublicAuthConfigResponse (US-31)"
            badge={inspectClientId}
            data={inspectResult.payload}
            testId="public-auth-config-json-viewer"
          />
        </div>
      )}
    </div>
  );
}
