import { InMemoryTenantPolicyRepository } from '../../../../../src/contexts/identity/infrastructure/persistence/repositories/tenant_policy/in_memory_tenant_policy_repository';
import { InMemorySecurityAuditLogger } from '../../../../../src/contexts/identity/infrastructure/logging/memory_security_audit_logger';
import { TenantPolicy } from '../../../../../src/contexts/identity/domain/entities/tenant_policy/entity';
import { TenantId } from '../../../../../src/contexts/identity/domain/value_objects/tenant_id/value';
import { OAuth2AuthenticationError } from '../../../../../src/contexts/identity/domain/exceptions/oauth2/error';
import { GetTenantPolicyQueryHandler } from '../../../../../src/contexts/identity/application/slices/tenants/queries/get_tenant_policy/handler';
import { UpsertTenantPolicyCommandHandler } from '../../../../../src/contexts/identity/application/slices/tenants/commands/upsert_tenant_policy/handler';
import { CacheProviderPort } from '../../../../../src/contexts/identity/application/ports/cache/cache_provider_port';

describe('Unit: US-30 TenantPolicy Application Handlers (Get & Upsert)', () => {
  let policyRepo: InMemoryTenantPolicyRepository;
  let auditLogger: InMemorySecurityAuditLogger;
  let mockCache: CacheProviderPort & { setKeys: string[]; deletedKeys: string[] };

  beforeEach(() => {
    policyRepo = new InMemoryTenantPolicyRepository();
    auditLogger = new InMemorySecurityAuditLogger();
    mockCache = {
      setKeys: [],
      deletedKeys: [],
      async get<T>(_key: string): Promise<T | null> {
        return null;
      },
      async set(key: string) {
        mockCache.setKeys.push(key);
      },
      async delete(key: string) {
        mockCache.deletedKeys.push(key);
      },
    };
  });

  describe('GetTenantPolicyQueryHandler', () => {
    it('should return default policy with isDefault: true when no policy is stored', async () => {
      const handler = new GetTenantPolicyQueryHandler(policyRepo);
      const result = await handler.execute({
        targetTenantId: 'tenant-acme',
        callerTenantId: 'tenant-acme',
      });

      expect(result.tenantId).toBe('tenant-acme');
      expect(result.isDefault).toBe(true);
      expect(result.requiredAttributes).toBeDefined();
      expect(result.allowedAuthMethods).toBeDefined();
    });

    it('should return stored policy with isDefault: false when policy exists', async () => {
      const tenant = TenantId.create('tenant-custom');
      const policy = TenantPolicy.create({
        tenantId: tenant,
        requiredAttributes: { phone: true },
        kycPolicy: { required: true, minLevel: 'biometric_liveness' },
        allowedAuthMethods: { password: true, passkeys: true, federatedOidc: false },
        updatedBy: 'admin-01',
      });
      await policyRepo.save(policy);

      const handler = new GetTenantPolicyQueryHandler(policyRepo);
      const result = await handler.execute({
        targetTenantId: 'tenant-custom',
        callerTenantId: 'tenant-custom',
      });

      expect(result.tenantId).toBe('tenant-custom');
      expect(result.isDefault).toBe(false);
      expect(result.requiredAttributes.phone).toBe(true);
      expect(result.kycPolicy.required).toBe(true);
      expect(result.kycPolicy.minLevel).toBe('biometric_liveness');
      expect(result.allowedAuthMethods.password).toBe(true);
      expect(result.allowedAuthMethods.passkeys).toBe(true);
      expect(result.allowedAuthMethods.federatedOidc).toBe(false);
    });

    it('should allow root operator to query policy for any tenant', async () => {
      const handler = new GetTenantPolicyQueryHandler(policyRepo);
      const result = await handler.execute({
        targetTenantId: 'tenant-foreign',
        callerTenantId: 'system',
        isRootOperator: true,
      });

      expect(result.tenantId).toBe('tenant-foreign');
      expect(result.isDefault).toBe(true);
    });

    it('should throw OAuth2AuthenticationError (403) when caller queries another tenant without root operator privileges', async () => {
      const handler = new GetTenantPolicyQueryHandler(policyRepo);

      await expect(
        handler.execute({
          targetTenantId: 'tenant-other',
          callerTenantId: 'tenant-mine',
          isRootOperator: false,
        })
      ).rejects.toThrow(OAuth2AuthenticationError);
    });
  });

  describe('UpsertTenantPolicyCommandHandler', () => {
    it('should allow tenant_admin of the same tenant to create and update policy', async () => {
      const handler = new UpsertTenantPolicyCommandHandler(policyRepo, auditLogger, mockCache);

      // 1. Initial creation
      const created = await handler.execute({
        targetTenantId: 'tenant-beta',
        callerTenantId: 'tenant-beta',
        callerRoles: ['tenant_admin'],
        actorId: 'admin-beta-01',
        requiredAttributes: { phone: false },
        allowedAuthMethods: { password: true, passkeys: false, federatedOidc: false },
      });

      expect(created.tenantId).toBe('tenant-beta');
      expect(created.isDefault).toBe(false);
      expect(created.requiredAttributes.phone).toBe(false);
      expect(mockCache.setKeys).toContain('auth_config_ver:tenant-beta');

      // 2. Subsequent update
      const updated = await handler.execute({
        targetTenantId: 'tenant-beta',
        callerTenantId: 'tenant-beta',
        callerRoles: ['admin'],
        actorId: 'admin-beta-02',
        requiredAttributes: { phone: true },
        allowedAuthMethods: { password: true, passkeys: true, federatedOidc: true },
      });

      expect(updated.requiredAttributes.phone).toBe(true);
      expect(updated.allowedAuthMethods.passkeys).toBe(true);
      expect(updated.allowedAuthMethods.federatedOidc).toBe(true);

      const events = auditLogger.getEvents();
      expect(events.some((e) => e.eventType === 'TENANT_POLICY_UPDATED')).toBe(true);
    });

    it('should allow root operator to upsert policy for any tenant and record elevated cross-tenant audit event', async () => {
      const handler = new UpsertTenantPolicyCommandHandler(policyRepo, auditLogger, mockCache);

      const result = await handler.execute({
        targetTenantId: 'tenant-gamma',
        callerTenantId: 'system',
        isRootOperator: true,
        actorId: 'superadmin-global',
        requiredAttributes: { phone: true },
        allowedAuthMethods: { password: true, passkeys: false, federatedOidc: true },
      });

      expect(result.tenantId).toBe('tenant-gamma');
      expect(result.isDefault).toBe(false);

      const events = auditLogger.getEvents();
      expect(
        events.some((e) => e.eventType === 'PLATFORM_OPERATOR_CROSS_TENANT_ACTION')
      ).toBe(true);
    });

    it('should reject non-admin non-root caller with 403 access_denied', async () => {
      const handler = new UpsertTenantPolicyCommandHandler(policyRepo, auditLogger, mockCache);

      await expect(
        handler.execute({
          targetTenantId: 'tenant-delta',
          callerTenantId: 'tenant-delta',
          callerRoles: ['regular_user'],
          actorId: 'user-01',
        })
      ).rejects.toThrow(OAuth2AuthenticationError);
    });

    it('should reject admin from another tenant attempting cross-tenant mutation with 403 access_denied', async () => {
      const handler = new UpsertTenantPolicyCommandHandler(policyRepo, auditLogger, mockCache);

      await expect(
        handler.execute({
          targetTenantId: 'tenant-other',
          callerTenantId: 'tenant-mine',
          callerRoles: ['tenant_admin'],
          actorId: 'admin-01',
          isRootOperator: false,
        })
      ).rejects.toThrow(OAuth2AuthenticationError);
    });
  });
});

