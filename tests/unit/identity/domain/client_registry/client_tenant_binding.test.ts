import { ClientTenantBinding } from '../../../../../src/contexts/identity/domain/entities/client_tenant_binding/entity';
import { ClientId } from '../../../../../src/contexts/identity/domain/value_objects/client_id/value';
import { TenantId } from '../../../../../src/contexts/identity/domain/value_objects/tenant_id/value';
import { OriginDomain } from '../../../../../src/contexts/identity/domain/value_objects/origin_domain/value';
import { DomainValidationError } from '../../../../../src/contexts/identity/domain/exceptions/user/error';

describe('Unit: US-29 ClientTenantBinding Domain & Domain Normalization', () => {
  it('should normalize customDomain to lowercase and validate exact redirect_uri and CORS origin matches', () => {
    const binding = ClientTenantBinding.create({
      id: '11111111-1111-4111-8111-111111111111',
      clientId: ClientId.create('ecommerce-saas'),
      tenantId: TenantId.create('tusherramientas-a'),
      customDomain: '  Tienda-A.TusHerramientas.COM ',
      allowedRedirectUris: ['https://tienda-a.tusherramientas.com/callback'],
      allowedCorsOrigins: ['https://tienda-a.tusherramientas.com'],
    });

    expect(binding.getCustomDomain()).toBe('tienda-a.tusherramientas.com');
    expect(binding.matchesRedirectUri('https://tienda-a.tusherramientas.com/callback')).toBe(true);
    expect(binding.matchesRedirectUri('https://toolbox-b.com/callback')).toBe(false);
    expect(binding.matchesCorsOrigin('https://tienda-a.tusherramientas.com')).toBe(true);
    expect(binding.matchesCorsOrigin('https://evil.example.com')).toBe(false);
  });

  it('should reject customDomain containing protocol, port, or path', () => {
    expect(() =>
      ClientTenantBinding.create({
        id: '22222222-2222-4222-8222-222222222222',
        clientId: ClientId.create('ecommerce-saas'),
        tenantId: TenantId.create('tusherramientas-a'),
        customDomain: 'https://tienda-a.tusherramientas.com/path',
      })
    ).toThrow(DomainValidationError);
  });

  it('should reject empty id when creating', () => {
    expect(() =>
      ClientTenantBinding.create({
        id: '   ',
        clientId: ClientId.create('ecommerce-saas'),
        tenantId: TenantId.create('tusherramientas-a'),
      })
    ).toThrow(DomainValidationError);
  });

  it('should toggle active state on deactivate() and activate()', () => {
    const binding = ClientTenantBinding.create({
      id: '33333333-3333-4333-8333-333333333333',
      clientId: ClientId.create('ecommerce-saas'),
      tenantId: TenantId.create('toolbox-b'),
      customDomain: 'toolbox-b.com',
    });

    expect(binding.isActive()).toBe(true);
    binding.deactivate();
    expect(binding.isActive()).toBe(false);
    binding.activate();
    expect(binding.isActive()).toBe(true);
  });

  it('should handle edge cases in matchesRedirectUri and matchesCorsOrigin', () => {
    const emptyBinding = ClientTenantBinding.create({
      id: '44444444-4444-4444-8444-444444444444',
      clientId: ClientId.create('ecommerce-saas'),
      tenantId: TenantId.create('toolbox-c'),
      allowedRedirectUris: [],
      allowedCorsOrigins: [],
    });

    expect(emptyBinding.matchesRedirectUri('')).toBe(false);
    expect(emptyBinding.matchesRedirectUri(null as unknown as string)).toBe(false);
    expect(emptyBinding.matchesRedirectUri(undefined as unknown as string)).toBe(false);
    expect(emptyBinding.matchesCorsOrigin('https://example.com')).toBe(false);

    const activeBinding = ClientTenantBinding.create({
      id: '55555555-5555-4555-8555-555555555555',
      clientId: ClientId.create('ecommerce-saas'),
      tenantId: TenantId.create('toolbox-c'),
      allowedCorsOrigins: [OriginDomain.create('https://valid.example.com')],
    });

    // Invalid url string passed to matchesCorsOrigin catches error and returns false
    expect(activeBinding.matchesCorsOrigin('invalid-origin-syntax')).toBe(false);
    expect(activeBinding.matchesCorsOrigin(OriginDomain.create('https://other.example.com'))).toBe(false);
    expect(activeBinding.matchesCorsOrigin(OriginDomain.create('https://valid.example.com'))).toBe(true);
  });

  it('should support partial updates and update timestamps', () => {
    const binding = ClientTenantBinding.create({
      id: '66666666-6666-4666-8666-666666666666',
      clientId: ClientId.create('ecommerce-saas'),
      tenantId: TenantId.create('toolbox-d'),
      customDomain: 'sub1.example.com',
      allowedRedirectUris: ['https://sub1.example.com/callback'],
      allowedCorsOrigins: ['https://sub1.example.com'],
    });

    const initialUpdatedAt = binding.getUpdatedAt();

    binding.update({
      customDomain: 'sub2.example.com',
      allowedRedirectUris: ['https://sub2.example.com/cb'],
      allowedCorsOrigins: ['https://sub2.example.com'],
      isActive: false,
    });

    expect(binding.getCustomDomain()).toBe('sub2.example.com');
    expect(binding.getAllowedRedirectUris()).toEqual(['https://sub2.example.com/cb']);
    expect(binding.getAllowedCorsOrigins().map((o) => o.getValue())).toEqual(['https://sub2.example.com']);
    expect(binding.isActive()).toBe(false);
    expect(binding.getUpdatedAt().getTime()).toBeGreaterThanOrEqual(initialUpdatedAt.getTime());
  });

  it('should reconstitute existing binding with preserved timestamps', () => {
    const createdAt = new Date(Date.now() - 100000);
    const updatedAt = new Date(Date.now() - 50000);

    const binding = ClientTenantBinding.reconstitute({
      id: '77777777-7777-4777-8777-777777777777',
      clientId: ClientId.create('ecommerce-saas'),
      tenantId: TenantId.create('toolbox-e'),
      customDomain: 'sub3.example.com',
      allowedRedirectUris: ['https://sub3.example.com/callback'],
      allowedCorsOrigins: ['https://sub3.example.com'],
      isActive: true,
      createdAt,
      updatedAt,
    });

    expect(binding.getId()).toBe('77777777-7777-4777-8777-777777777777');
    expect(binding.getClientId().getValue()).toBe('ecommerce-saas');
    expect(binding.getTenantId().getValue()).toBe('toolbox-e');
    expect(binding.getCreatedAt()).toBe(createdAt);
    expect(binding.getUpdatedAt()).toBe(updatedAt);
  });
});
