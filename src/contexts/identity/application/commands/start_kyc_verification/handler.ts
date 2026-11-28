import { randomUUID } from 'crypto';
import {
  KycLevel,
  UserKycVerification,
} from '../../../domain/entities/kyc_verification/entity';
import { UserKycVerificationRepositoryPort } from '../../../domain/ports/repositories/user_kyc_verification_repository_port';
import { TenantPolicy } from '../../../domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '../../../domain/ports/repositories/tenant_policy_repository_port';
import { TenantId } from '../../../domain/value_objects/tenant_id/value';
import { KycVerificationPort } from '../../ports/kyc/kyc_verification_port';
import { SecurityAuditLoggerPort } from '../../ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '../../../infrastructure/logging/memory_security_audit_logger';
import { KycStatusDTO, toKycStatusDTO } from '../../dtos/kyc/dto';

export interface StartKycSessionCommand {
  readonly userId: string;
  readonly tenantId: string;
  readonly level?: KycLevel;
  readonly ip?: string;
}

export interface StartKycSessionResponseDTO extends KycStatusDTO {
  readonly sessionUrl: string;
  readonly mode: 'deterministic_dev' | 'external_provider';
}

export class StartKycVerificationCommandHandler {
  constructor(
    private readonly kycRepository: UserKycVerificationRepositoryPort,
    private readonly kycPort: KycVerificationPort,
    private readonly policyRepository?: TenantPolicyRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger()
  ) {}

  public async execute(cmd: StartKycSessionCommand): Promise<StartKycSessionResponseDTO> {
    const tenantId = TenantId.create(cmd.tenantId);
    let level: KycLevel = cmd.level ?? 'basic';

    if (!cmd.level && this.policyRepository) {
      const persisted = await this.policyRepository.findByTenantId(tenantId);
      const policy = persisted ?? TenantPolicy.defaultFor(tenantId);
      level = policy.getKycPolicy().minLevel;
    }

    const session = await this.kycPort.startVerificationSession({
      userId: cmd.userId,
      tenantId: tenantId.getValue(),
      level,
    });

    const existing = await this.kycRepository.findByUserAndTenant(cmd.userId, tenantId);
    const verification =
      existing ??
      UserKycVerification.create({
        id: randomUUID(),
        userId: cmd.userId,
        tenantId,
        level,
      });

    verification.startSession(level, session.providerRef);
    await this.kycRepository.save(verification);

    await this.auditLogger.logEvent({
      eventType: 'KYC_SESSION_STARTED',
      severity: 'INFO',
      status: 'SUCCESS',
      tenantId: tenantId.getValue(),
      actor: { userId: cmd.userId, type: 'USER', ip: cmd.ip },
      timestamp: new Date(),
      details: {
        providerRef: session.providerRef,
        level,
        mode: session.mode,
      },
    });

    return {
      ...toKycStatusDTO(verification),
      sessionUrl: session.sessionUrl,
      mode: session.mode,
    };
  }
}
