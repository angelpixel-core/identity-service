import type { AuthContextParams } from './common';

export interface KycStatus {
  userId: string;
  tenantId: string;
  status: string;
  level: string;
  kycVerified: boolean;
  providerRef: string | null;
  verifiedAt: string | null;
  expiresAt: string | null;
}

export interface StartKycSessionParams extends AuthContextParams {
  level?: string;
}

export interface StartKycSessionResponse extends KycStatus {
  sessionUrl: string;
  mode: 'deterministic_dev' | 'external_provider';
}

export type GetKycStatusParams = AuthContextParams;
