import { ClientsResource } from '../src/resources/clients_resource';
import { IdentityServiceClient } from '../src/client';
import { AUTH, AUTH_HEADERS, createMockTransport } from './mock_transport';

describe('SDK Resource: ClientsResource', () => {
  it('list should GET /api/v1/clients with auth headers', async () => {
    const transport = createMockTransport({ clients: [] });
    const result = await new ClientsResource(transport).list(AUTH);

    expect(transport.get).toHaveBeenCalledWith('/api/v1/clients', { headers: AUTH_HEADERS, timeoutMs: undefined });
    expect(result).toEqual({ clients: [] });
  });

  it('register should POST body fields and omit credentials from body', async () => {
    const transport = createMockTransport({ clientId: 'web-app', clientSecret: 's3cret' }, 201);
    const result = await new ClientsResource(transport).register({
      ...AUTH,
      clientId: 'web-app',
      clientName: 'Web App',
      clientType: 'confidential',
    });

    const [path, body, options] = transport.post.mock.calls[0] as any[];
    expect(path).toBe('/api/v1/clients');
    expect(body).toEqual({ clientId: 'web-app', clientName: 'Web App', clientType: 'confidential' });
    expect(options.headers).toEqual(AUTH_HEADERS);
    expect(result.clientSecret).toBe('s3cret');
  });

  it('register should map targetTenantId to body.tenantId for root operators', async () => {
    const transport = createMockTransport({});
    await new ClientsResource(transport).register({
      ...AUTH,
      clientId: 'c1',
      clientName: 'C1',
      clientType: 'public',
      targetTenantId: 'other-tenant',
    });

    expect((transport.post.mock.calls[0] as any[])[1]).toMatchObject({ tenantId: 'other-tenant' });
  });

  it('update should PATCH with encoded clientId', async () => {
    const transport = createMockTransport({});
    await new ClientsResource(transport).update({ ...AUTH, clientId: 'a/b', status: 'suspended' });

    expect(transport.patch).toHaveBeenCalledWith(
      '/api/v1/clients/a%2Fb',
      { status: 'suspended' },
      { headers: AUTH_HEADERS, timeoutMs: undefined }
    );
  });

  it('rotateSecret should POST gracePeriodSeconds', async () => {
    const transport = createMockTransport({ clientId: 'c1', clientSecret: 'new' });
    const result = await new ClientsResource(transport).rotateSecret({
      ...AUTH,
      clientId: 'c1',
      gracePeriodSeconds: 60,
    });

    expect(transport.post).toHaveBeenCalledWith(
      '/api/v1/clients/c1/rotate-secret',
      { gracePeriodSeconds: 60 },
      { headers: AUTH_HEADERS, timeoutMs: undefined }
    );
    expect(result.clientSecret).toBe('new');
  });

  it('should throw when transport lacks PATCH', async () => {
    const transport = { post: jest.fn() };
    await expect(new ClientsResource(transport).update({ ...AUTH, clientId: 'c1' })).rejects.toThrow(
      'no implementa el método PATCH'
    );
  });

  it('should propagate typed transport errors', async () => {
    const transport = createMockTransport();
    transport.get.mockRejectedValueOnce(new Error('403'));
    await expect(new ClientsResource(transport).list(AUTH)).rejects.toThrow('403');
  });

  it('should be exposed as IdentityServiceClient.clients', () => {
    expect(new IdentityServiceClient({ transport: createMockTransport() }).clients).toBeInstanceOf(
      ClientsResource
    );
  });
});
