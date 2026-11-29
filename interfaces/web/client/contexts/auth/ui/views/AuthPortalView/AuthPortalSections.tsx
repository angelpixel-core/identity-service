import React from 'react';
import { AuthSession, UserProfile } from '../../../../identity/domain/types';
import { RegisterForm } from '../../../../identity/ui/components/RegisterForm';
import { LoginForm } from '../../../../identity/ui/components/LoginForm';
import { KycBadgeStatus, UserProfileCard } from '../../../../identity/ui/components/UserProfileCard';
import { PasskeysPanel } from '../../../../identity/ui/components/PasskeysPanel';
import { KycVerificationPanel } from '../../../../identity/ui/components/KycVerificationPanel';
import { M3AlertBanner } from '../../../../../design-system/components/M3Primitives';
import { DynamicAuthConfig } from '../../../data/auth_portal.api';
import type { AuthTab } from './AuthPortalView';

export function AuthPortalSelector({
  activeTab,
  menuOpen,
  visibleTabs,
  dropdownRef,
  onToggleMenu,
  onSelectTab,
}: {
  activeTab: AuthTab;
  menuOpen: boolean;
  visibleTabs: readonly { id: AuthTab; label: string }[];
  dropdownRef: React.RefObject<HTMLDivElement | null>;
  onToggleMenu: () => void;
  onSelectTab: (tab: AuthTab) => void;
}) {
  const activeLabel = visibleTabs.find((t) => t.id === activeTab)?.label ?? 'Cuenta';
  return (
    <div className="m3-portal-selector" ref={dropdownRef}>
      <span id="portal-flow-label" className="m3-portal-selector__label">
        Flujo de Identidad
      </span>
      <div className="m3-dropdown">
        <button
          type="button"
          className="m3-dropdown__trigger"
          aria-haspopup="listbox"
          aria-expanded={menuOpen}
          aria-labelledby="portal-flow-label"
          onClick={onToggleMenu}
        >
          <span>{activeLabel}</span>
          <svg
            className={`m3-dropdown__chevron ${menuOpen ? 'm3-dropdown__chevron--open' : ''}`.trim()}
            width="12"
            height="12"
            viewBox="0 0 12 12"
            aria-hidden="true"
          >
            <path fill="currentColor" d="M2.5 4.5 6 8l3.5-3.5z" />
          </svg>
        </button>

        {menuOpen && (
          <ul role="listbox" aria-labelledby="portal-flow-label" className="m3-dropdown__menu">
            {visibleTabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <li key={tab.id} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    className={`m3-dropdown__option ${isSelected ? 'm3-dropdown__option--active' : ''}`.trim()}
                    onClick={() => onSelectTab(tab.id)}
                  >
                    <span>{tab.label}</span>
                    {isSelected && <span aria-hidden="true">✓</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function AuthPasswordDisabledView({
  defaultTenantId,
  passkeysEnabled,
  clientId,
  onSessionChange,
}: {
  defaultTenantId: string;
  passkeysEnabled: boolean;
  clientId?: string;
  onSessionChange: (session: AuthSession) => void;
}) {
  return (
    <div className="m3-stack">
      <M3AlertBanner
        severity="warning"
        title="Método deshabilitado"
        message="La autenticación por contraseña está deshabilitada para este tenant."
        testId="auth-password-disabled-banner"
      />
      {passkeysEnabled && (
        <LoginForm
          key={`login-pk-${defaultTenantId}`}
          defaultTenantId={defaultTenantId}
          disabled
          passkeysEnabled
          clientId={clientId}
          onSuccess={onSessionChange}
        />
      )}
    </div>
  );
}

function AuthAuthenticatedView({
  session,
  authConfig,
  kycStatus,
  passkeysEnabled,
  clientId,
  fetchProfile,
  onLogout,
  onKycStatusChange,
}: {
  session: AuthSession;
  authConfig: DynamicAuthConfig | null;
  kycStatus?: KycBadgeStatus;
  passkeysEnabled: boolean;
  clientId?: string;
  fetchProfile: () => Promise<UserProfile>;
  onLogout: () => void;
  onKycStatusChange: (status: KycBadgeStatus) => void;
}) {
  return (
    <div>
      <UserProfileCard fetchProfile={fetchProfile} session={session} kycStatus={kycStatus} onLogout={onLogout} />
      <KycVerificationPanel
        session={session}
        kycRequired={Boolean(authConfig?.kycRequired)}
        kycMinLevel={authConfig?.kycMinLevel}
        onStatusChange={onKycStatusChange}
      />
      {passkeysEnabled && <PasskeysPanel session={session} clientId={clientId} />}
    </div>
  );
}

export function AuthAccountTab({
  session,
  authConfig,
  kycStatus,
  accountMode,
  defaultTenantId,
  clientId,
  passwordEnabled,
  passkeysEnabled,
  requirePhone,
  fetchProfile,
  onLogout,
  onKycStatusChange,
  onAccountModeChange,
  onSessionChange,
}: {
  session: AuthSession | null;
  authConfig: DynamicAuthConfig | null;
  kycStatus?: KycBadgeStatus;
  accountMode: 'register' | 'login';
  defaultTenantId: string;
  clientId?: string;
  passwordEnabled: boolean;
  passkeysEnabled: boolean;
  requirePhone: boolean;
  fetchProfile: () => Promise<UserProfile>;
  onLogout: () => void;
  onKycStatusChange: (status: KycBadgeStatus) => void;
  onAccountModeChange: (mode: 'register' | 'login') => void;
  onSessionChange: (session: AuthSession) => void;
}) {
  if (session) {
    return (
      <AuthAuthenticatedView
        session={session}
        authConfig={authConfig}
        kycStatus={kycStatus}
        passkeysEnabled={passkeysEnabled}
        clientId={clientId}
        fetchProfile={fetchProfile}
        onLogout={onLogout}
        onKycStatusChange={onKycStatusChange}
      />
    );
  }

  if (!passwordEnabled) {
    return (
      <AuthPasswordDisabledView
        defaultTenantId={defaultTenantId}
        passkeysEnabled={passkeysEnabled}
        clientId={clientId}
        onSessionChange={onSessionChange}
      />
    );
  }

  const isRegister = accountMode === 'register';
  const kycRequired = Boolean(authConfig?.kycRequired);

  return (
    <div>
      <div className="m3-tabs" role="tablist" aria-label="Modo de cuenta" style={{ marginBottom: '0.75rem' }}>
        <button
          type="button"
          role="tab"
          aria-selected={isRegister}
          className={`m3-tab ${isRegister ? 'm3-tab--active' : ''}`.trim()}
          onClick={() => onAccountModeChange('register')}
          data-testid="auth-mode-register"
        >
          Registrarse
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isRegister}
          className={`m3-tab ${!isRegister ? 'm3-tab--active' : ''}`.trim()}
          onClick={() => onAccountModeChange('login')}
          data-testid="auth-mode-login"
        >
          Iniciar Sesión
        </button>
      </div>

      {isRegister ? (
        <div>
          <h2 className="m3-section-title">Registro de Nuevo Usuario</h2>
          <RegisterForm
            key={`reg-${defaultTenantId}-${requirePhone}-${kycRequired}`}
            defaultTenantId={defaultTenantId}
            requirePhone={requirePhone}
            kycRequired={kycRequired}
            kycMinLevel={authConfig?.kycMinLevel}
            onSuccess={onSessionChange}
          />
        </div>
      ) : (
        <div>
          <h2 className="m3-section-title">Iniciar Sesión</h2>
          <LoginForm
            key={`login-${defaultTenantId}-${passkeysEnabled}`}
            defaultTenantId={defaultTenantId}
            passkeysEnabled={passkeysEnabled}
            clientId={clientId}
            onSuccess={onSessionChange}
          />
        </div>
      )}
    </div>
  );
}
