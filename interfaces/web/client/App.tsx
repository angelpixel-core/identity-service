import { useState } from 'react';
import { DefaultAuthApiClient } from './contexts/identity/data/identity.api';
import { AuthSession, UserProfile } from './contexts/identity/domain/types';
import { BoundedShell, PlatformNavTab, resolveSurfaceFromPath } from './shell/BoundedShell';
import { AuthPortalView } from './contexts/auth/ui/views/AuthPortalView';
import { TenantConsoleView } from './contexts/tenant/ui/views/TenantConsoleView';
import { PlatformConsoleView } from './contexts/platform/ui/views/PlatformConsoleView';

const authApiClient = new DefaultAuthApiClient();

export function App() {
  const [platformTab, setPlatformTab] = useState<PlatformNavTab>('posture');
  const [session, setSession] = useState<AuthSession | null>(() => {
    const stored = localStorage.getItem('identity_session');
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch {
        return null;
      }
    }
    return null;
  });

  const handleRegisterSuccess = (newSession: AuthSession) => {
    setSession(newSession);
    localStorage.setItem('identity_session', JSON.stringify(newSession));
  };

  const handleLogout = () => {
    setSession(null);
    localStorage.removeItem('identity_session');
  };

  const fetchProfile = async (): Promise<UserProfile> => {
    let activeSession = session;
    try {
      const latestStored = localStorage.getItem('identity_session');
      if (latestStored) {
        activeSession = JSON.parse(latestStored) as AuthSession;
      }
    } catch {
      throw new Error('Invalid identity_session in localStorage');
    }

    if (!activeSession) {
      throw new Error('No active session');
    }

    return authApiClient.getProfile(activeSession);
  };

  const activePath =
    typeof window !== 'undefined' ? window.location.pathname : '/auth';
  const surface = resolveSurfaceFromPath(activePath);

  return (
    <BoundedShell
      session={session}
      activePlatformTab={platformTab}
      onPlatformTabChange={setPlatformTab}
    >
      {session && surface === 'platform' ? (
        <PlatformConsoleView
          session={session}
          activeTab={platformTab}
          onTabChange={setPlatformTab}
        />
      ) : session && surface === 'tenant' ? (
        <TenantConsoleView session={session} />
      ) : (
        <AuthPortalView
          session={session}
          onSessionChange={handleRegisterSuccess}
          onLogout={handleLogout}
          fetchProfile={fetchProfile}
        />
      )}
    </BoundedShell>
  );
}
