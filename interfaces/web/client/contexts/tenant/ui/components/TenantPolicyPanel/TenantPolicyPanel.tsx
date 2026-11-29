import { useEffect, useState } from 'react';
import {
  M3AlertBanner,
  M3Button,
  M3Chip,
  M3JsonViewer,
} from '../../../../../design-system/components/M3Primitives';
import {
  AuthConfigInspectionResult,
  fetchTenantPolicy,
  inspectPublicAuthConfig,
  KycMinLevel,
  saveTenantPolicy,
  TenantPolicyDTO,
} from '../../../data/tenant.api';
import { AuthSession } from '../../../../identity/domain/types';
import {
  TenantAuthConfigInspector,
  TenantPolicyFieldsGrid,
  TenantPolicyHeaderBar,
} from './TenantPolicySections';

export type { KycMinLevel, TenantPolicyDTO };

export interface TenantPolicyEditorProps {
  readonly tenantId: string;
  readonly session: AuthSession;
  readonly readOnly: boolean;
  readonly testIdPrefix: string;
}

/**
 * Shared TenantPolicy editor form used by both /tenant (scoped) and /platform (root).
 */
export function TenantPolicyEditor({
  tenantId,
  session,
  readOnly,
  testIdPrefix,
}: TenantPolicyEditorProps) {
  const [policy, setPolicy] = useState<TenantPolicyDTO | null>(null);
  const [phoneRequired, setPhoneRequired] = useState(false);
  const [kycRequired, setKycRequired] = useState(false);
  const [kycMinLevel, setKycMinLevel] = useState<KycMinLevel>('basic');
  const [allowPassword, setAllowPassword] = useState(true);
  const [allowPasskeys, setAllowPasskeys] = useState(true);
  const [allowFederatedOidc, setAllowFederatedOidc] = useState(true);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const applyPolicyToForm = (dto: TenantPolicyDTO) => {
    setPolicy(dto);
    setPhoneRequired(dto.requiredAttributes.phone);
    setKycRequired(dto.kycPolicy.required);
    setKycMinLevel(dto.kycPolicy.minLevel);
    setAllowPassword(dto.allowedAuthMethods.password);
    setAllowPasskeys(dto.allowedAuthMethods.passkeys);
    setAllowFederatedOidc(dto.allowedAuthMethods.federatedOidc);
  };

  const loadPolicy = async (targetTenantId: string) => {
    const normalized = targetTenantId.trim();
    if (!normalized) return;
    setLoading(true);
    setError(null);
    setSuccessMessage(null);
    try {
      applyPolicyToForm(await fetchTenantPolicy(session, normalized));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de red cargando la política');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPolicy(tenantId);
  }, [tenantId, session.token, session.tenantId]);

  const handleSave = async () => {
    if (readOnly) return;
    const normalized = tenantId.trim();
    if (!normalized) return;

    if (!allowPassword && !allowPasskeys && !allowFederatedOidc) {
      setError('Debe habilitarse al menos un método de autenticación.');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const updated = await saveTenantPolicy(session, normalized, {
        requiredAttributes: { phone: phoneRequired },
        kycPolicy: { required: kycRequired, minLevel: kycMinLevel },
        allowedAuthMethods: {
          password: allowPassword,
          passkeys: allowPasskeys,
          federatedOidc: allowFederatedOidc,
        },
      });
      applyPolicyToForm(updated);
      setSuccessMessage(`Política actualizada para el tenant "${updated.tenantId}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de red guardando la política');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="m3-stack">
      <TenantPolicyHeaderBar
        policy={policy}
        testIdPrefix={testIdPrefix}
        loading={loading}
        onReload={() => loadPolicy(tenantId)}
      />

      {error && (
        <M3AlertBanner severity="error" title="Error en Política" message={error} testId={`${testIdPrefix}-error`} />
      )}
      {successMessage && (
        <M3AlertBanner
          severity="success"
          title="Política Guardada"
          message={successMessage}
          testId={`${testIdPrefix}-success`}
        />
      )}

      <TenantPolicyFieldsGrid
        testIdPrefix={testIdPrefix}
        readOnly={readOnly}
        phoneRequired={phoneRequired}
        kycRequired={kycRequired}
        kycMinLevel={kycMinLevel}
        allowPassword={allowPassword}
        allowPasskeys={allowPasskeys}
        allowFederatedOidc={allowFederatedOidc}
        onPhoneRequiredChange={setPhoneRequired}
        onKycRequiredChange={setKycRequired}
        onKycMinLevelChange={setKycMinLevel}
        onAllowPasswordChange={setAllowPassword}
        onAllowPasskeysChange={setAllowPasskeys}
        onAllowFederatedOidcChange={setAllowFederatedOidc}
      />

      {!readOnly && (
        <div className="m3-row-between">
          <span className="m3-workspace-subtitle">
            Los cambios aplican inmediatamente al tenant <strong>{tenantId}</strong>.
          </span>
          <M3Button
            variant="filled"
            onClick={handleSave}
            disabled={saving || loading}
            data-testid={`${testIdPrefix}-save-btn`}
          >
            {saving ? 'Guardando...' : 'Guardar Política'}
          </M3Button>
        </div>
      )}

      {policy && (
        <M3JsonViewer
          title="Snapshot TenantPolicyDTO"
          badge={policy.tenantId}
          data={policy}
          testId={`${testIdPrefix}-json-viewer`}
        />
      )}
    </div>
  );
}

export interface TenantPolicyPanelProps {
  session: AuthSession;
}

/**
 * Panel Tenant Workspace (/tenant): Política de Identidad del tenant activo (US-30).
 */
export function TenantPolicyPanel({ session }: TenantPolicyPanelProps) {
  const [inspectClientId, setInspectClientId] = useState('portal-web');
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [inspectResult, setInspectResult] = useState<AuthConfigInspectionResult | null>(null);

  const handleInspectAuthConfig = async () => {
    setInspecting(true);
    setInspectError(null);
    try {
      setInspectResult(
        await inspectPublicAuthConfig({
          clientId: inspectClientId,
          tenantId: session.tenantId,
        })
      );
    } catch (err) {
      setInspectResult(null);
      setInspectError(err instanceof Error ? err.message : 'Error consultando /api/v1/auth/config');
    } finally {
      setInspecting(false);
    }
  };

  const canEdit = Boolean(
    session.roles?.some(
      (role) => role === 'tenant_admin' || role === 'admin' || role === 'system:superadmin'
    )
  );

  return (
    <div className="m3-stack" data-testid="tenant-policy-panel">
      <div className="m3-panel-header">
        <div>
          <h2 className="m3-section-title" style={{ marginBottom: '0.25rem' }}>
            Política de Identidad del Tenant (US-30)
          </h2>
          <p className="m3-workspace-subtitle">
            Atributos requeridos, requisitos KYC y métodos de autenticación permitidos para{' '}
            <strong>{session.tenantId}</strong>.
          </p>
        </div>
        {!canEdit && (
          <M3Chip
            label="Solo lectura (rol member)"
            tone="warning"
            testId="tenant-policy-readonly-chip"
          />
        )}
      </div>

      {!canEdit && (
        <M3AlertBanner
          severity="info"
          title="Modo solo lectura"
          message="Tu rol actual permite consultar la política del tenant, pero solo tenant_admin o admin pueden modificarla."
          testId="tenant-policy-readonly-banner"
        />
      )}

      <TenantPolicyEditor
        tenantId={session.tenantId}
        session={session}
        readOnly={!canEdit}
        testIdPrefix="tenant-policy"
      />

      <TenantAuthConfigInspector
        tenantId={session.tenantId}
        inspectClientId={inspectClientId}
        inspecting={inspecting}
        inspectError={inspectError}
        inspectResult={inspectResult}
        onClientIdChange={setInspectClientId}
        onInspect={handleInspectAuthConfig}
      />
    </div>
  );
}
