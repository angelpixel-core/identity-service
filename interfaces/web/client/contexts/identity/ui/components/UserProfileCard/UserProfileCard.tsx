import { useState, useEffect, useCallback } from 'react';
import { M3Button, M3Chip } from '../../../../../design-system/components/M3Primitives';
import { AuthSession, UserProfile } from '../../../domain/types';

export type KycBadgeStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface UserProfileCardProps {
  fetchProfile: () => Promise<UserProfile>;
  initialProfile?: UserProfile;
  session?: Partial<AuthSession>;
  kycStatus?: KycBadgeStatus;
  onLogout?: () => void;
}

function formatKycBadge(status: KycBadgeStatus): {
  label: string;
  tone: 'success' | 'warning' | 'error' | 'neutral';
} {
  if (status === 'VERIFIED') return { label: 'KYC: Verificado', tone: 'success' };
  if (status === 'PENDING') return { label: 'KYC: Pendiente', tone: 'warning' };
  if (status === 'REJECTED') return { label: 'KYC: Rechazado', tone: 'error' };
  return { label: 'KYC: Sin verificar', tone: 'neutral' };
}

function formatProviderLabel(provider?: string): string | null {
  if (provider === 'google') return 'Google OIDC';
  if (provider === 'microsoft') return 'Microsoft Entra ID';
  if (provider === 'local') return 'Local';
  return null;
}

function ProfileAvatar({ avatarUrl, displayName, email }: { avatarUrl?: string; displayName?: string; email: string }) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={displayName || email}
        referrerPolicy="no-referrer"
        style={{ width: '44px', height: '44px', borderRadius: '999px', objectFit: 'cover' }}
      />
    );
  }
  if (!displayName) return null;
  return (
    <div
      aria-hidden="true"
      style={{
        width: '44px',
        height: '44px',
        borderRadius: '999px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 600,
        background: 'var(--md-sys-color-primary-container, #d3e3fd)',
        color: 'var(--md-sys-color-on-primary-container, #041e49)',
      }}
    >
      {displayName.slice(0, 1).toUpperCase()}
    </div>
  );
}

type ProfileDisplayModel = {
  displayName?: string;
  avatarUrl?: string;
  providerLabel: string | null;
  roles?: readonly string[];
};

function resolveProfileDisplay(
  profile: UserProfile,
  session?: Partial<AuthSession> | null
): ProfileDisplayModel {
  const activeSession = session ?? undefined;
  return {
    displayName: profile.name ?? activeSession?.name,
    avatarUrl: profile.picture ?? activeSession?.picture,
    providerLabel: formatProviderLabel(profile.provider ?? activeSession?.provider),
    roles: profile.roles ?? activeSession?.roles,
  };
}

function ProfileDetailsSection({
  profile,
  displayName,
  providerLabel,
  roles,
}: {
  profile: UserProfile;
  displayName?: string;
  providerLabel?: string | null;
  roles?: readonly string[];
}) {
  return (
    <section className="profile-details">
      <dl>
        {displayName && (
          <div>
            <dt>Name:</dt>
            <dd>{displayName}</dd>
          </div>
        )}
        <div>
          <dt>User ID:</dt>
          <dd>{profile.id || profile.userId}</dd>
        </div>
        <div>
          <dt>Email:</dt>
          <dd>{profile.email}</dd>
        </div>
        {providerLabel && (
          <div>
            <dt>Provider:</dt>
            <dd>{providerLabel}</dd>
          </div>
        )}
        {roles && roles.length > 0 && (
          <div>
            <dt>Roles:</dt>
            <dd>{roles.join(', ')}</dd>
          </div>
        )}
        {profile.createdAt && (
          <div>
            <dt>Member Since:</dt>
            <dd>{new Date(profile.createdAt).toLocaleDateString()}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

/**
 * Componente visual de tarjeta de perfil de usuario contextualizada por Tenant.
 * Muestra información del usuario activo, identificador de organización y estados de carga/error.
 */
export function UserProfileCard({
  fetchProfile,
  initialProfile,
  session,
  kycStatus,
  onLogout,
}: UserProfileCardProps) {
  const [profile, setProfile] = useState<UserProfile | null>(initialProfile ?? null);
  const [loading, setLoading] = useState<boolean>(!initialProfile);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchProfile();
      setProfile(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [fetchProfile]);

  useEffect(() => {
    if (!initialProfile) {
      loadData();
    }
  }, [loadData, initialProfile]);

  if (loading) {
    return (
      <div role="status" aria-live="polite" className="user-profile-loading">
        <p>Loading profile...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="user-profile-error">
        <p>{error}</p>
        <button type="button" onClick={loadData}>
          Retry
        </button>
      </div>
    );
  }

  if (!profile) {
    return null;
  }

  const { displayName, avatarUrl, providerLabel, roles } = resolveProfileDisplay(profile, session);
  const kycBadge = kycStatus ? formatKycBadge(kycStatus) : null;

  return (
    <article className="user-profile-card">
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-start',
          gap: '0.875rem',
        }}
      >
        <ProfileAvatar avatarUrl={avatarUrl} displayName={displayName} email={profile.email} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}>
          <h2 style={{ margin: 0 }}>{displayName || 'User Profile'}</h2>
          <div className="m3-cluster">
            <span className="badge-tenant">Tenant: {profile.tenantId}</span>
            {kycBadge && (
              <M3Chip label={kycBadge.label} tone={kycBadge.tone} testId="profile-kyc-badge" />
            )}
          </div>
        </div>
      </header>
      <ProfileDetailsSection
        profile={profile}
        displayName={displayName}
        providerLabel={providerLabel}
        roles={roles}
      />
      <footer style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
        <button type="button" onClick={loadData}>
          Reload
        </button>
        {onLogout && (
          <M3Button variant="outlined" className="m3-btn--danger" onClick={onLogout}>
            Cerrar Sesión
          </M3Button>
        )}
      </footer>
    </article>
  );
}

