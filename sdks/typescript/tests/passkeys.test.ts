import { PasskeysResource } from '../src/resources/passkeys_resource';
import { IdentityServiceClient } from '../src/client';
import { AUTH, AUTH_HEADERS, createMockTransport } from './mock_transport';

const OPTS = { headers: AUTH_HEADERS, timeoutMs: undefined };

describe('SDK Resource: PasskeysResource', () => {
  it('beginRegistration should POST options request with Bearer', async () => {
    const transport = createMockTransport({ challenge: 'abc' });
    const result = await new PasskeysResource(transport).beginRegistration({ ...AUTH, clientId: 'web-app' });

    expect(transport.post).toHaveBeenCalledWith(
      '/api/v1/auth/passkeys/register/options',
      { clientId: 'web-app' },
      OPTS
    );
    expect(result.challenge).toBe('abc');
  });

  it('verifyRegistration should POST attestation response', async () => {
    const transport = createMockTransport({ id: 'p1' }, 201);
    await new PasskeysResource(transport).verifyRegistration({ ...AUTH, response: { id: 'cred' } });

    expect(transport.post).toHaveBeenCalledWith(
      '/api/v1/auth/passkeys/register/verify',
      { response: { id: 'cred' } },
      OPTS
    );
  });

  it('list should GET passkeys', async () => {
    const transport = createMockTransport({ count: 1, passkeys: [{ id: 'p1' }] });
    const result = await new PasskeysResource(transport).list(AUTH);

    expect(transport.get).toHaveBeenCalledWith('/api/v1/auth/passkeys', OPTS);
    expect(result.count).toBe(1);
  });

  it('revoke should DELETE by encoded id', async () => {
    const transport = createMockTransport({ revoked: true, id: 'p/1' });
    await new PasskeysResource(transport).revoke({ ...AUTH, id: 'p/1' });

    expect(transport.delete).toHaveBeenCalledWith('/api/v1/auth/passkeys/p%2F1', OPTS);
  });

  it('beginAuthentication should send only x-tenant-id (no Bearer)', async () => {
    const transport = createMockTransport({ challenge: 'c' });
    await new PasskeysResource(transport).beginAuthentication({ tenantId: 'acme-corp', email: 'a@acme.com' });

    expect(transport.post).toHaveBeenCalledWith(
      '/api/v1/auth/passkeys/login/options',
      { email: 'a@acme.com' },
      { headers: { 'x-tenant-id': 'acme-corp' }, timeoutMs: undefined }
    );
  });

  it('verifyAuthentication should POST assertion without Bearer', async () => {
    const transport = createMockTransport({ accessToken: 'tok' });
    const result = await new PasskeysResource(transport).verifyAuthentication({
      tenantId: 'acme-corp',
      response: { id: 'cred' },
      challenge: 'c',
    });

    expect(transport.post).toHaveBeenCalledWith(
      '/api/v1/auth/passkeys/login/verify',
      { response: { id: 'cred' }, challenge: 'c' },
      { headers: { 'x-tenant-id': 'acme-corp' }, timeoutMs: undefined }
    );
    expect(result.accessToken).toBe('tok');
  });

  it('should be exposed as IdentityServiceClient.passkeys', () => {
    expect(new IdentityServiceClient({ transport: createMockTransport() }).passkeys).toBeInstanceOf(
      PasskeysResource
    );
  });
});
