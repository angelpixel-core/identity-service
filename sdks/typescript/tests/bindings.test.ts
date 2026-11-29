import { BindingsResource } from '../src/resources/bindings_resource';
import { IdentityServiceClient } from '../src/client';
import { AUTH, AUTH_HEADERS, createMockTransport } from './mock_transport';

const OPTS = { headers: AUTH_HEADERS, timeoutMs: undefined };

describe('SDK Resource: BindingsResource', () => {
  it('list should GET bindings of a client', async () => {
    const transport = createMockTransport({ count: 0, bindings: [] });
    const result = await new BindingsResource(transport).list({ ...AUTH, clientId: 'web-app' });

    expect(transport.get).toHaveBeenCalledWith('/api/v1/clients/web-app/bindings', OPTS);
    expect(result.count).toBe(0);
  });

  it('create should POST and map bindingTenantId to body.tenantId', async () => {
    const transport = createMockTransport({ id: 'b1' }, 201);
    await new BindingsResource(transport).create({
      ...AUTH,
      clientId: 'web-app',
      bindingTenantId: 'globex',
      customDomain: 'login.globex.com',
      allowedCorsOrigins: ['https://globex.com'],
    });

    expect(transport.post).toHaveBeenCalledWith(
      '/api/v1/clients/web-app/bindings',
      { tenantId: 'globex', customDomain: 'login.globex.com', allowedCorsOrigins: ['https://globex.com'] },
      OPTS
    );
  });

  it('update should PATCH with encoded ids', async () => {
    const transport = createMockTransport({ id: 'b 1' });
    await new BindingsResource(transport).update({
      ...AUTH,
      clientId: 'web-app',
      bindingId: 'b 1',
      isActive: false,
    });

    expect(transport.patch).toHaveBeenCalledWith(
      '/api/v1/clients/web-app/bindings/b%201',
      { isActive: false },
      OPTS
    );
  });

  it('revoke should DELETE the binding', async () => {
    const transport = createMockTransport({ revoked: true, bindingId: 'b1' });
    const result = await new BindingsResource(transport).revoke({ ...AUTH, clientId: 'c1', bindingId: 'b1' });

    expect(transport.delete).toHaveBeenCalledWith('/api/v1/clients/c1/bindings/b1', OPTS);
    expect(result.revoked).toBe(true);
  });

  it('should throw when transport lacks DELETE', async () => {
    const transport = { post: jest.fn() };
    await expect(
      new BindingsResource(transport).revoke({ ...AUTH, clientId: 'c1', bindingId: 'b1' })
    ).rejects.toThrow('no implementa el método DELETE');
  });

  it('should be exposed as IdentityServiceClient.bindings', () => {
    expect(new IdentityServiceClient({ transport: createMockTransport() }).bindings).toBeInstanceOf(
      BindingsResource
    );
  });
});
