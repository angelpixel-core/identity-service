import { UserRepositoryPort } from '@identity/domain/ports/repositories/user_repository_port';
import { HashProviderPort } from '@identity/application/ports/security/hash_provider_port';
import { TokenProviderPort } from '@identity/application/ports/security/token_provider_port';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';
import { TenantPolicy } from '@identity/domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '@identity/domain/ports/repositories/tenant_policy_repository_port';
import { Email } from '@identity/domain/value_objects/email/value';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { KycClaimsResolver } from '@identity/application/slices/kyc/services/kyc_claims_resolver';
import type { LoginUserCommand } from './command';
import type { LoginUserResponseDTO } from './dto';

export type { LoginUserCommand } from './command';
export type { LoginUserResponseDTO } from './dto';

/**
 * Command Handler: LoginUser (US-32)
 * Autentica un usuario local con email + password respetando TenantPolicy (allowedAuthMethods.password)
 * y registrando eventos de auditoría AUTH_LOGIN_SUCCESS / AUTH_LOGIN_FAILURE.
 */
export class LoginUserCommandHandler {
  constructor(
    private readonly userRepository: UserRepositoryPort,
    private readonly hashProvider: HashProviderPort,
    private readonly tokenProvider: TokenProviderPort,
    private readonly policyRepository?: TenantPolicyRepositoryPort,
    private readonly auditLogger: SecurityAuditLoggerPort = new InMemorySecurityAuditLogger(),
    private readonly kycClaimsResolver?: KycClaimsResolver
  ) {}

  private async assertPasswordLoginAllowed(
    tenantId: TenantId,
    email: Email,
    ip?: string
  ): Promise<void> {
    if (!this.policyRepository) return;
    const persisted = await this.policyRepository.findByTenantId(tenantId);
    const policy = persisted ?? TenantPolicy.defaultFor(tenantId);
    if (policy.getAllowedAuthMethods().password) return;

    await this.auditLogger.logEvent({
      eventType: 'AUTH_LOGIN_FAILURE',
      severity: 'WARN',
      status: 'DENIED',
      tenantId: tenantId.getValue(),
      ip,
      timestamp: new Date(),
      reason: 'auth_method_disabled_for_tenant',
      details: { email: email.getValue(), method: 'password' },
    });
    throw new OAuth2AuthenticationError(
      'auth_method_disabled_for_tenant',
      `Password login is disabled for tenant "${tenantId.getValue()}"`,
      403
    );
  }

  private async authenticateUser(email: Email, tenantId: TenantId, cmd: LoginUserCommand) {
    const user = await this.userRepository.findByEmail(email, tenantId);
    if (!user || !user.hasLocalPassword()) {
      await this.auditLogger.logEvent({
        eventType: 'AUTH_LOGIN_FAILURE',
        severity: 'WARN',
        status: 'FAILURE',
        tenantId: tenantId.getValue(),
        ip: cmd.ip,
        timestamp: new Date(),
        reason: 'invalid_credentials',
        details: { email: email.getValue() },
      });
      throw new OAuth2AuthenticationError('invalid_credentials', 'Invalid email or password', 401);
    }

    const passwordMatches = await this.hashProvider.compare(cmd.password, user.getPasswordHash());
    if (!passwordMatches) {
      await this.auditLogger.logEvent({
        eventType: 'AUTH_LOGIN_FAILURE',
        severity: 'WARN',
        status: 'FAILURE',
        tenantId: tenantId.getValue(),
        actor: { userId: user.getId(), type: 'USER', ip: cmd.ip },
        timestamp: new Date(),
        reason: 'invalid_credentials',
        details: { email: email.getValue() },
      });
      throw new OAuth2AuthenticationError('invalid_credentials', 'Invalid email or password', 401);
    }
    return user;
  }

  public async execute(cmd: LoginUserCommand): Promise<LoginUserResponseDTO> {
    const email = Email.create(cmd.email);
    const tenantId = TenantId.create(cmd.tenantId);

    await this.assertPasswordLoginAllowed(tenantId, email, cmd.ip);
    const user = await this.authenticateUser(email, tenantId, cmd);

    const kycClaims = this.kycClaimsResolver
      ? await this.kycClaimsResolver.resolveClaims(user.getId(), user.getTenantId().getValue())
      : null;

    const accessToken = await this.tokenProvider.generateToken({
      userId: user.getId(),
      email: user.getEmail().getValue(),
      tenantId: user.getTenantId().getValue(),
      roles: user.getRoles(),
      actorType: user.isSuperadmin() ? 'platform_operator' : 'user',
      ...(kycClaims ? { claims: kycClaims } : {}),
    });

    await this.auditLogger.logEvent({
      eventType: 'AUTH_LOGIN_SUCCESS',
      severity: 'INFO',
      status: 'SUCCESS',
      tenantId: user.getTenantId().getValue(),
      actor: { userId: user.getId(), type: user.isSuperadmin() ? 'OPERATOR' : 'USER', ip: cmd.ip },
      timestamp: new Date(),
      details: { email: user.getEmail().getValue(), method: 'password' },
    });

    return {
      userId: user.getId(),
      email: user.getEmail().getValue(),
      tenantId: user.getTenantId().getValue(),
      roles: user.getRoles(),
      phone: user.getPhone()?.getValue() ?? null,
      accessToken,
    };
  }
}
