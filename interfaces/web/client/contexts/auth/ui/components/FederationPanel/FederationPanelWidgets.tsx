import { useState } from 'react';
import {
  M3AlertBanner,
  M3Button,
  M3JsonViewer,
} from '../../../../../design-system/components/M3Primitives';
import { FederatedCallbackResult } from '../../../data/auth_portal.api';
import { FederationIdentityCard } from './FederationPanelSections';

export function FederationHeader() {
  const [showUseCaseInfo, setShowUseCaseInfo] = useState(false);
  return (
    <div>
      <div className="m3-title-with-info">
        <h2 className="m3-section-title" style={{ marginBottom: 0 }}>
          Federación Social &amp; JIT Provisioning
        </h2>
        <button
          type="button"
          className="m3-info-btn"
          aria-label="Información de casos de uso"
          aria-expanded={showUseCaseInfo}
          title={'US-10: Login OIDC Externo\nUS-11: Account Linking & JIT Provisioning'}
          onClick={() => setShowUseCaseInfo((prev) => !prev)}
        >
          i
        </button>
      </div>
      <p className="m3-workspace-subtitle">
        Inicia sesión con proveedores externos OIDC y vincula identidades en el inquilino.
      </p>
      {showUseCaseInfo && (
        <div className="m3-info-popover" role="note">
          <strong>US-10:</strong> Inicio de sesión OIDC externo (Google / Microsoft) y validación
          Anti-CSRF (<code>state</code> / <code>nonce</code>).
          <br />
          <strong>US-11:</strong> Vinculación automática de cuentas (Account Linking) y
          aprovisionamiento Just-In-Time (JIT).
        </div>
      )}
    </div>
  );
}

export function FederationLiveAuthBanner({
  providerDisplayName,
  redirectUri,
  busy,
  onOpenLiveLogin,
}: {
  providerDisplayName: string;
  redirectUri: string;
  busy: boolean;
  onOpenLiveLogin: () => void;
}) {
  return (
    <div className="m3-stack" style={{ gap: '0.5rem' }}>
      <M3AlertBanner
        severity="info"
        title={`Autorización OIDC Live (${providerDisplayName})`}
        message={`Abre la URL oficial del proveedor para autenticarte y recibir el código real en ${redirectUri}.`}
      />
      <div className="m3-actions-row">
        <M3Button
          variant="tonal"
          onClick={onOpenLiveLogin}
          disabled={busy}
          data-testid="federation-live-auth-link"
        >
          Abrir Login en {providerDisplayName}
        </M3Button>
      </div>
    </div>
  );
}

export function FederationResultsSection({
  error,
  result,
  tenantId,
  provider,
  traceparent,
}: {
  error: string | null;
  result: unknown;
  tenantId: string;
  provider: string;
  traceparent: string | null;
}) {
  const federatedResult =
    result && typeof result === 'object' ? (result as FederatedCallbackResult) : null;
  const activeProfile = federatedResult?.userProfile;

  return (
    <>
      {error && <M3AlertBanner severity="error" title="Error de Federación" message={error} />}

      {activeProfile && (
        <FederationIdentityCard
          activeProfile={activeProfile}
          federatedResult={federatedResult}
          fallbackTenantId={tenantId}
        />
      )}

      {result !== null && (
        <M3JsonViewer
          title="Respuesta Federación OIDC"
          badge={traceparent ?? provider}
          data={result}
          testId="federation-output-viewer"
        />
      )}
    </>
  );
}
