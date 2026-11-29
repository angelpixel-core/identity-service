import { KycLevel } from '../../../../../domain/entities/kyc_verification/entity';

export interface StartKycSessionCommand {
  readonly userId: string;
  readonly tenantId: string;
  readonly level?: KycLevel;
  readonly ip?: string;
}

export type StartKycVerificationCommand = StartKycSessionCommand;
