import { KycResource } from '../src/resources/kyc_resource';
import { IdentityServiceClient } from '../src/client';
import { AUTH, AUTH_HEADERS, createMockTransport } from './mock_transport';

const OPTS = { headers: AUTH_HEADERS, timeoutMs: undefined };

describe('SDK Resource: KycResource', () => {
  it('startSession should POST level and return session url', async () => {
    const transport = createMockTransport({ sessionUrl: 'https://kyc/s/1', mode: 'deterministic_dev' }, 201);
    const result = await new KycResource(transport).startSession({ ...AUTH, level: 'basic' });

    expect(transport.post).toHaveBeenCalledWith('/api/v1/auth/kyc/sessions', { level: 'basic' }, OPTS);
    expect(result.sessionUrl).toBe('https://kyc/s/1');
  });

  it('getStatus should GET kyc status', async () => {
    const transport = createMockTransport({ status: 'verified', kycVerified: true });
    const result = await new KycResource(transport).getStatus(AUTH);

    expect(transport.get).toHaveBeenCalledWith('/api/v1/auth/kyc/status', OPTS);
    expect(result.kycVerified).toBe(true);
  });

  it('getStatus should throw when transport lacks GET', async () => {
    const transport = { post: jest.fn() };
    await expect(new KycResource(transport).getStatus(AUTH)).rejects.toThrow('no implementa el método GET');
  });

  it('should be exposed as IdentityServiceClient.kyc', () => {
    expect(new IdentityServiceClient({ transport: createMockTransport() }).kyc).toBeInstanceOf(KycResource);
  });
});
