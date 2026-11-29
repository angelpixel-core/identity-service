import { UserRepositoryPort } from '@identity/domain/ports/repositories/user_repository_port';
import { FederatedIdentityRepositoryPort } from '@identity/domain/ports/repositories/federated_identity_repository_port';
import { TokenProviderPort } from '@identity/application/ports/security/token_provider_port';
import { RefreshSessionRepositoryPort } from '@identity/domain/ports/repositories/refresh_session_repository_port';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { KycClaimsResolver } from '@identity/application/slices/kyc/services/kyc_claims_resolver';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { Email } from '@identity/domain/value_objects/email/value';
import { User } from '@identity/domain/entities/user/aggregate';
import { FederatedIdentity } from '@identity/domain/entities/federated_identity/aggregate';
import { RefreshSession } from '@identity/domain/entities/refresh_session/aggregate';
import { LinkOrProvisionFederatedUserCommand } from './command';
import { FederatedUserSessionResultDTO } from './dto';

export class LinkOrProvisionFederatedUserCommandHandler {
  constructor(
    private readonly userRepository: UserRepositoryPort,
    private readonly federatedIdentityRepository: FederatedIdentityRepositoryPort,
    private readonly tokenProvider: TokenProviderPort,
    private readonly refreshSessionRepository: RefreshSessionRepositoryPort,
    private readonly auditLogger?: SecurityAuditLoggerPort,
    private readonly kycClaimsResolver?: KycClaimsResolver
  ) { }

  private async emitFederatedAuthAudit(
    method: 'federation_existing_link' | 'federation_account_linked' | 'federation_jit_provisioned',
    userId: string,
    tenantId: TenantId,
    command: LinkOrProvisionFederatedUserCommand
  ): Promise<void> {
    const { userProfile, clientId, ip } = command;
    await this.auditLogger?.logEvent({
      eventType: 'client_authenticated',
      clientId: clientId || userProfile.provider,
      timestamp: new Date(),
      ip,
      metadata: {
        userId,
        tenantId: tenantId.getValue(),
        provider: userProfile.provider,
        subject: userProfile.externalSubjectId,
        method,
      },
    });
  }

  private async resolveExistingIdentityUser(
    existingIdentity: FederatedIdentity,
    tenantId: TenantId,
    command: LinkOrProvisionFederatedUserCommand
  ): Promise<User> {
    if (!existingIdentity.belongsToTenant(tenantId)) {
      await this.auditLogger?.logEvent({
        eventType: 'cross_tenant_violation',
        timestamp: new Date(),
        ip: command.ip,
        reason: 'CROSS_TENANT_VIOLATION: Federated identity belongs to a different tenant',
        metadata: {
          identityTenantId: existingIdentity.getTenantId().getValue(),
          attemptedTenantId: tenantId.getValue(),
          provider: command.userProfile.provider,
          subject: command.userProfile.externalSubjectId,
        },
      });
      throw new Error('Federated identity belongs to another tenant organization');
    }

    const user = await this.userRepository.findById(existingIdentity.getUserId(), tenantId);
    if (!user) {
      throw new Error(`Inconsistent federated state: linked user "${existingIdentity.getUserId()}" not found`);
    }
    await this.emitFederatedAuthAudit('federation_existing_link', user.getId(), tenantId, command);
    return user;
  }

  private async linkOrProvisionUser(
    tenantId: TenantId,
    email: Email,
    command: LinkOrProvisionFederatedUserCommand
  ): Promise<{ user: User; isNewUser: boolean; linked: boolean }> {
    const existingIdentity = await this.federatedIdentityRepository.findByProviderAndSubject(
      command.userProfile.provider,
      command.userProfile.externalSubjectId
    );
    if (existingIdentity) {
      const user = await this.resolveExistingIdentityUser(existingIdentity, tenantId, command);
      return { user, isNewUser: false, linked: false };
    }

    const existingUserByEmail = await this.userRepository.findByEmail(email, tenantId);
    const isNewUser = !existingUserByEmail;
    const user = existingUserByEmail ?? User.createFederatedUser({ email, tenantId });
    if (isNewUser) {
      await this.userRepository.save(user);
    }

    const newIdentity = FederatedIdentity.create({
      userId: user.getId(),
      tenantId,
      provider: command.userProfile.provider,
      externalSubjectId: command.userProfile.externalSubjectId,
      externalEmail: email,
    });
    await this.federatedIdentityRepository.save(newIdentity);
    await this.emitFederatedAuthAudit(
      isNewUser ? 'federation_jit_provisioned' : 'federation_account_linked',
      user.getId(),
      tenantId,
      command
    );
    return { user, isNewUser, linked: true };
  }

  public async execute(
    command: LinkOrProvisionFederatedUserCommand
  ): Promise<FederatedUserSessionResultDTO> {
    const { userProfile } = command;

    if (!userProfile.emailVerified) {
      await this.auditLogger?.logEvent({
        eventType: 'federation_callback_failed',
        timestamp: new Date(),
        ip: command.ip,
        reason: 'Unverified external email: email_verified must be true',
        metadata: {
          provider: userProfile.provider,
          email: userProfile.email,
          tenantId: command.tenantId,
        },
      });
      throw new Error(`Cannot link or provision account: ${userProfile.provider} email "${userProfile.email}" is not verified`);
    }

    const tenantId = TenantId.create(command.tenantId);
    const email = Email.create(userProfile.email);
    const { user, isNewUser, linked } = await this.linkOrProvisionUser(tenantId, email, command);

    // 4. Emitir sesión nativa: Access Token RS256 & RefreshSession (Sliding Session)
    const effectiveClientId = command.clientId || `${userProfile.provider}-federated-client`;
    const nowEpoch = Math.floor(Date.now() / 1000);

    const kycClaims = this.kycClaimsResolver
      ? await this.kycClaimsResolver.resolveClaims(user.getId(), user.getTenantId().getValue())
      : null;

    const accessToken = await this.tokenProvider.generateToken({
      userId: user.getId(),
      email: user.getEmail().getValue(),
      tenantId: user.getTenantId().getValue(),
      claims: {
        iss: 'https://auth.angelpixel.io',
        sub: user.getId(),
        tenant_id: user.getTenantId().getValue(),
        email: user.getEmail().getValue(),
        client_id: effectiveClientId,
        token_type: 'Bearer',
        auth_time: nowEpoch,
        provider: userProfile.provider,
        ...(kycClaims ?? {}),
      },
    });

    const { session, plainToken } = RefreshSession.create({
      userId: user.getId(),
      tenantId,
      clientId: effectiveClientId,
    });

    await this.refreshSessionRepository.save(session);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 3600,
      refreshToken: plainToken,
      user: {
        id: user.getId(),
        email: user.getEmail().getValue(),
        tenantId: user.getTenantId().getValue(),
      },
      isNewUser,
      linked,
      provider: userProfile.provider,
    };
  }
}
