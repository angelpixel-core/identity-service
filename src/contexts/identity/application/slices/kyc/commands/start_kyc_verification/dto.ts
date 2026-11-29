import { KycStatusDTO } from '@identity/application/slices/kyc/dtos/dto';

export interface StartKycSessionResponseDTO extends KycStatusDTO {
  readonly sessionUrl: string;
  readonly mode: 'deterministic_dev' | 'external_provider';
}

export type StartKycVerificationResult = StartKycSessionResponseDTO;
