import { useEffect, useRef, useState } from 'react';
import { AuthSession, UserProfile } from '../../../../identity/domain/types';
import { KycBadgeStatus } from '../../../../identity/ui/components/UserProfileCard';
import { OidcDiscoveryPanel } from '../../components/OidcDiscoveryPanel';
import { PkceAndSessionsPanel } from '../../components/PkceAndSessionsPanel';
import { FederationPanel } from '../../components/FederationPanel';
import {
  AuthConfigQuery,
  DynamicAuthConfig,
  fetchPublicAuthConfig,
} from '../../../data/auth_portal.api';
import { AuthAccountTab, AuthPortalSelector } from './AuthPortalSections';

export type AuthTab = 'account' | 'oidc' | 'pkce' | 'federation';

export type { AuthConfigQuery };

export interface AuthPortalViewProps {
  session: AuthSession | null;
  onSessionChange: (session: AuthSession) => void;
  onLogout: () => void;
  fetchProfile: () => Promise<UserProfile>;
  authConfigQuery?: AuthConfigQuery;
}

const AUTH_TABS: readonly { id: AuthTab; label: string }[] = [
  { id: 'account', label: 'Cuenta' },
  { id: 'oidc', label: 'OIDC & JWKS' },
  { id: 'pkce', label: 'PKCE & Sesiones' },
  { id: 'federation', label: 'Federación' },
];

function readAuthConfigQueryFromUrl(): AuthConfigQuery | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const clientId = params.get('client_id')?.trim();
  if (!clientId) return null;
  const tenantId = params.get('tenant_id')?.trim() || undefined;
  const domain = params.get('domain')?.trim() || undefined;
  return { clientId, tenantId, domain };
}

function resolveAllowedMethods(authConfig: DynamicAuthConfig | null) {
  const methods = authConfig?.allowedAuthMethods;
  return {
    federationEnabled: methods?.federatedOidc ?? true,
    passwordEnabled: methods?.password ?? true,
    passkeysEnabled: methods?.passkeys ?? true,
  };
}

function resolveAuthPortalFlags(
  authConfig: DynamicAuthConfig | null,
  effectiveQuery: AuthConfigQuery | null
) {
  const { federationEnabled, passwordEnabled, passkeysEnabled } = resolveAllowedMethods(authConfig);
  const requirePhone = Boolean(authConfig?.requiredFields.includes('phone'));
  const defaultTenantId = authConfig?.tenantId || effectiveQuery?.tenantId || 'acme-corp';
  const visibleTabs = AUTH_TABS.filter((tab) => tab.id !== 'federation' || federationEnabled);
  return { federationEnabled, passwordEnabled, passkeysEnabled, requirePhone, defaultTenantId, visibleTabs };
}

function useAuthConfigLoader(
  effectiveQuery: AuthConfigQuery | null,
  setAuthConfig: (config: DynamicAuthConfig | null) => void
) {
  useEffect(() => {
    if (!effectiveQuery?.clientId) {
      setAuthConfig(null);
      return;
    }

    let cancelled = false;
    void fetchPublicAuthConfig(effectiveQuery)
      .then((config) => {
        if (!cancelled && config) setAuthConfig(config);
      })
      .catch(() => {
        // Fallback silencioso a modo standalone si /auth/config no está disponible
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveQuery?.clientId, effectiveQuery?.tenantId, effectiveQuery?.domain]);
}

function useDropdownDismiss(
  menuOpen: boolean,
  dropdownRef: React.RefObject<HTMLDivElement | null>,
  setMenuOpen: (open: boolean) => void
) {
  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);
}

/**
 * Superficie /auth completa (US-24 / US-32):
 * Agrupa Cuenta (US-01/02/32), OIDC/JWKS (US-07), PKCE/Refresh (US-08/09) y Federación (US-10/11).
 */
export function AuthPortalView({
  session,
  onSessionChange,
  onLogout,
  fetchProfile,
  authConfigQuery,
}: AuthPortalViewProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('account');
  const [accountMode, setAccountMode] = useState<'register' | 'login'>('register');
  const [menuOpen, setMenuOpen] = useState(false);
  const [authConfig, setAuthConfig] = useState<DynamicAuthConfig | null>(null);
  const [kycStatus, setKycStatus] = useState<KycBadgeStatus | undefined>(undefined);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const effectiveQuery = authConfigQuery ?? readAuthConfigQueryFromUrl();
  useAuthConfigLoader(effectiveQuery, setAuthConfig);
  useDropdownDismiss(menuOpen, dropdownRef, setMenuOpen);

  const flags = resolveAuthPortalFlags(authConfig, effectiveQuery);

  return (
    <div className="m3-stack">
      <AuthPortalSelector
        activeTab={activeTab}
        menuOpen={menuOpen}
        visibleTabs={flags.visibleTabs}
        dropdownRef={dropdownRef}
        onToggleMenu={() => setMenuOpen((prev) => !prev)}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setMenuOpen(false);
        }}
      />

      <div key={activeTab} className="m3-view-panel">
        {activeTab === 'account' && (
          <AuthAccountTab
            session={session}
            authConfig={authConfig}
            kycStatus={kycStatus}
            accountMode={accountMode}
            defaultTenantId={flags.defaultTenantId}
            clientId={effectiveQuery?.clientId}
            passwordEnabled={flags.passwordEnabled}
            passkeysEnabled={flags.passkeysEnabled}
            requirePhone={flags.requirePhone}
            fetchProfile={fetchProfile}
            onLogout={onLogout}
            onKycStatusChange={setKycStatus}
            onAccountModeChange={setAccountMode}
            onSessionChange={onSessionChange}
          />
        )}

        {activeTab === 'oidc' && <OidcDiscoveryPanel />}
        {activeTab === 'pkce' && <PkceAndSessionsPanel />}
        {activeTab === 'federation' && flags.federationEnabled && (
          <FederationPanel
            defaultTenantId={flags.defaultTenantId}
            federatedProviders={authConfig?.federatedProviders}
            onFederatedSession={(fedSession) => {
              onSessionChange(fedSession);
              setActiveTab('account');
            }}
          />
        )}
      </div>
    </div>
  );
}
