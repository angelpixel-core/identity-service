import { TenantsResource } from '../src/resources/tenants_resource';
import { IdentityServiceClient } from '../src/client';
import { AUTH, AUTH_HEADERS, createMockTransport } from './mock_transport';

const OPTS = { headers: AUTH_HEADERS, timeoutMs: undefined };

describe('SDK Resource: TenantsResource', () => {
  it('getPolicy should GET the policy of the target tenant', async () => {
    const transport = createMockTransport({ tenantId: 'acme-corp', isDefault: true });
    const result = await new TenantsResource(transport).getPolicy({ ...AUTH, targetTenantId: 'acme-corp' });

    expect(transport.get).toHaveBeenCalledWith('/api/v1/tenants/acme-corp/policy', OPTS);
    expect(result.isDefault).toBe(true);
  });

  it('upsertPolicy should PUT policy fields without credentials', async () => {
    const transport = createMockTransport({});
    await new TenantsResource(transport).upsertPolicy({
      ...AUTH,
      targetTenantId: 'acme-corp',
      kycPolicy: { required: true, minLevel: 'basic' },
      allowedAuthMethods: { passkeys: true },
    });

    expect(transport.put).toHaveBeenCalledWith(
      '/api/v1/tenants/acme-corp/policy',
      { kycPolicy: { required: true, minLevel: 'basic' }, allowedAuthMethods: { passkeys: true } },
      OPTS
    );
  });

  it('listProviders should GET federation providers', async () => {
    const transport = createMockTransport({ providers: [] });
    await new TenantsResource(transport).listProviders({ ...AUTH, targetTenantId: 'acme-corp' });

    expect(transport.get).toHaveBeenCalledWith('/api/v1/tenants/acme-corp/federation/providers', OPTS);
  });

  it('upsertProvider should POST provider definition', async () => {
    const transport = createMockTransport({ providerKey: 'okta-corp' }, 201);
    await new TenantsResource(transport).upsertProvider({
      ...AUTH,
      targetTenantId: 'acme-corp',
      providerKey: 'okta-corp',
      displayName: 'Okta',
      issuerUrl: 'https://okta.example.com',
      clientId: 'abc',
    });

    expect(transport.post).toHaveBeenCalledWith(
      '/api/v1/tenants/acme-corp/federation/providers',
      { providerKey: 'okta-corp', displayName: 'Okta', issuerUrl: 'https://okta.example.com', clientId: 'abc' },
      OPTS
    );
  });

  it('removeProvider should DELETE with encoded providerKey', async () => {
    const transport = createMockTransport({ removed: true });
    await new TenantsResource(transport).removeProvider({
      ...AUTH,
      targetTenantId: 'acme-corp',
      providerKey: 'okta corp',
    });

    expect(transport.delete).toHaveBeenCalledWith(
      '/api/v1/tenants/acme-corp/federation/providers/okta%20corp',
      OPTS
    );
  });

  it('should throw when transport lacks PUT', async () => {
    const transport = { post: jest.fn() };
    await expect(
      new TenantsResource(transport).upsertPolicy({ ...AUTH, targetTenantId: 'acme-corp' })
    ).rejects.toThrow('no implementa el método PUT');
  });

  it('should be exposed as IdentityServiceClient.tenants', () => {
    expect(new IdentityServiceClient({ transport: createMockTransport() }).tenants).toBeInstanceOf(
      TenantsResource
    );
  });
});
