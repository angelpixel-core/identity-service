import { randomUUID } from 'crypto';
import {
  KycLevel,
  UserKycVerification,
} from '@identity/domain/entities/kyc_verification/entity';
import { UserKycVerificationRepositoryPort } from '@identity/domain/ports/repositories/user_kyc_verification_repository_port';
import { TenantPolicy } from '@identity/domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '@identity/domain/ports/repositories/tenant_policy_repository_port';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { KycVerificationPort } from '@identity/application/ports/kyc/kyc_verification_port';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';
import { toKycStatusDTO } from '@identity/application/slices/kyc/dtos/dto';
import { StartKycSessionCommand } from './command';
import { StartKycSessionResponseDTO } from './dto';

export type { StartKycSessionCommand, StartKycVerificationCommand } from './command';
export type { StartKycSessionResponseDTO, StartKycVerificationResult } from './dto';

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
