import { KycStatusDTO } from '../../dtos/dto';

export interface StartKycSessionResponseDTO extends KycStatusDTO {
  readonly sessionUrl: string;
  readonly mode: 'deterministic_dev' | 'external_provider';
}

export type StartKycVerificationResult = StartKycSessionResponseDTO;
