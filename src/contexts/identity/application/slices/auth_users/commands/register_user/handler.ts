import { randomUUID } from 'crypto';
import { RegisterUserCommand } from './command';
import { RegisterUserResponseDTO } from '@identity/application/slices/auth_users/dtos/register_user/dto';
import { UserRepositoryPort } from '@identity/domain/ports/repositories/user_repository_port';
import { HashProviderPort } from '@identity/application/ports/security/hash_provider_port';
import { TokenProviderPort } from '@identity/application/ports/security/token_provider_port';
import { User } from '@identity/domain/entities/user/aggregate';
import { Email } from '@identity/domain/value_objects/email/value';
import { PhoneNumber } from '@identity/domain/value_objects/phone_number/value';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { TenantPolicy } from '@identity/domain/entities/tenant_policy/entity';
import { TenantPolicyRepositoryPort } from '@identity/domain/ports/repositories/tenant_policy_repository_port';
import { OAuth2AuthenticationError } from '@identity/domain/exceptions/oauth2/error';
import { KycClaimsResolver } from '@identity/application/slices/kyc/services/kyc_claims_resolver';
import {
  DomainValidationError,
  ConflictError,
} from '@identity/domain/exceptions/user/error';

/**
 * Command Handler: RegisterUserCommandHandler
 * Orquesta la lógica del caso de uso de registro de usuario (Write Slice).
 * Valida invariantes, verifica unicidad por tenant, hashea la contraseña,
 * persiste el agregado User y emite un token JWT autenticado con claims de tenant.
 */
export class RegisterUserCommandHandler {
  constructor(
    private readonly userRepository: UserRepositoryPort,
    private readonly hashProvider: HashProviderPort,
    private readonly tokenProvider: TokenProviderPort,
    private readonly policyRepository?: TenantPolicyRepositoryPort,
    private readonly kycClaimsResolver?: KycClaimsResolver
  ) {}

  private async assertRegistrationPolicy(tenantId: TenantId, rawPhone: string): Promise<void> {
    if (!this.policyRepository) return;
    const persisted = await this.policyRepository.findByTenantId(tenantId);
    const policy = persisted ?? TenantPolicy.defaultFor(tenantId);

    if (!policy.getAllowedAuthMethods().password) {
      throw new OAuth2AuthenticationError(
        'auth_method_disabled_for_tenant',
        `Password registration is disabled for tenant "${tenantId.getValue()}"`,
        403
      );
    }
    if (policy.getRequiredAttributes().phone && rawPhone.length === 0) {
      throw new DomainValidationError(
        `Phone number in E.164 format is required for tenant "${tenantId.getValue()}"`
      );
    }
  }

  private resolveRequestedRoles(tenantId: TenantId, roles?: string[]): string[] {
    const isRootTenant = tenantId.isRoot();
    const requestedRoles = roles || (isRootTenant ? ['superadmin', 'member'] : ['member']);
    if (requestedRoles.includes('superadmin') && !isRootTenant) {
      throw new DomainValidationError('Role "superadmin" can only be assigned within the root tenant ("system")');
    }
    return requestedRoles;
  }

  public async execute(command: RegisterUserCommand): Promise<RegisterUserResponseDTO> {
    this.validatePassword(command.password);

    const email = Email.create(command.email);
    const tenantId = TenantId.create(command.tenantId);
    const rawPhone = typeof command.phone === 'string' ? command.phone.trim() : '';

    await this.assertRegistrationPolicy(tenantId, rawPhone);

    const phone = rawPhone.length > 0 ? PhoneNumber.create(rawPhone) : null;
    const existingUser = await this.userRepository.findByEmail(email, tenantId);
    if (existingUser) {
      throw new ConflictError(
        `User with email "${email.getValue()}" already exists in tenant "${tenantId.getValue()}"`
      );
    }

    const requestedRoles = this.resolveRequestedRoles(tenantId, command.roles);
    const passwordHash = await this.hashProvider.hash(command.password);

    const newUser = User.create({
      id: randomUUID(),
      email,
      tenantId,
      passwordHash,
      roles: requestedRoles,
      phone,
    });
    await this.userRepository.save(newUser);

    const kycClaims = this.kycClaimsResolver
      ? await this.kycClaimsResolver.resolveClaims(newUser.getId(), newUser.getTenantId().getValue())
      : null;

    const accessToken = await this.tokenProvider.generateToken({
      userId: newUser.getId(),
      email: newUser.getEmail().getValue(),
      tenantId: newUser.getTenantId().getValue(),
      roles: newUser.getRoles(),
      actorType: newUser.isSuperadmin() ? 'platform_operator' : 'user',
      ...(kycClaims ? { claims: kycClaims } : {}),
    });

    const phoneValue = newUser.getPhone()?.getValue();
    return {
      userId: newUser.getId(),
      email: newUser.getEmail().getValue(),
      tenantId: newUser.getTenantId().getValue(),
      roles: newUser.getRoles(),
      ...(phoneValue ? { phone: phoneValue } : {}),
      accessToken,
    };
  }

  private validatePassword(password: string): void {
    if (!password || typeof password !== 'string' || password.trim().length === 0) {
      throw new DomainValidationError('Password must be a non-empty string');
    }

    if (password.length < 8) {
      throw new DomainValidationError('Password must be at least 8 characters long');
    }
  }
}

