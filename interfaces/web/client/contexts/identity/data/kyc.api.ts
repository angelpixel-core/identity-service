import { apiRequest } from '../../../shared/api.client';
import { AuthSession } from '../domain/types';

export type KycBadgeStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface KycStatusSnapshot {
  readonly status: KycBadgeStatus;
  readonly level: string;
  readonly kycVerified: boolean;
  readonly providerRef: string | null;
}

export async function fetchKycStatus(
  session: Pick<AuthSession, 'token' | 'tenantId'>
): Promise<KycStatusSnapshot | null> {
  const res = await apiRequest<KycStatusSnapshot>('/api/v1/auth/kyc/status', {
    token: session.token,
    tenantId: session.tenantId,
  });
  if (res.ok && res.data?.status) {
    return res.data;
  }
  return null;
}

export async function startKycVerificationSession(
  session: Pick<AuthSession, 'token' | 'tenantId'>,
  kycMinLevel?: string
): Promise<KycStatusSnapshot> {
  const level = kycMinLevel === 'biometric_liveness' ? 'biometric_liveness' : 'basic';
  const res = await apiRequest<
    KycStatusSnapshot & { sessionUrl?: string; mode?: string; message?: string; error?: string }
  >('/api/v1/auth/kyc/sessions', {
    method: 'POST',
    token: session.token,
    tenantId: session.tenantId,
    body: { level },
  });

  if (!res.ok) {
    throw new Error(
      res.data?.message ?? res.data?.error ?? 'No se pudo iniciar la verificación KYC'
    );
  }
  return res.data;
}
