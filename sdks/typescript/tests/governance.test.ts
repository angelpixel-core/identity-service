import { GovernanceResource } from '../src/resources/governance_resource';
import { IdentityServiceClient } from '../src/client';
import { AUTH, AUTH_HEADERS, createMockTransport } from './mock_transport';

const OPTS = { headers: AUTH_HEADERS, timeoutMs: undefined };

describe('SDK Resource: GovernanceResource', () => {
  it('getSecretsStatus should GET /api/v1/secrets/status', async () => {
    const transport = createMockTransport({ keys: [] });
    await new GovernanceResource(transport).getSecretsStatus(AUTH);

    expect(transport.get).toHaveBeenCalledWith('/api/v1/secrets/status', OPTS);
  });

  it('rotateSigningKey should POST keyId and grace period', async () => {
    const transport = createMockTransport({ rotated: true });
    await new GovernanceResource(transport).rotateSigningKey({ ...AUTH, keyId: 'k2', gracePeriodMs: 1000 });

    expect(transport.post).toHaveBeenCalledWith(
      '/api/v1/secrets/rotate-signing-key',
      { keyId: 'k2', gracePeriodMs: 1000 },
      OPTS
    );
  });

  it('rotateDbCredentials should POST databaseUrl', async () => {
    const transport = createMockTransport({ rotated: true });
    await new GovernanceResource(transport).rotateDbCredentials({ ...AUTH, databaseUrl: 'postgres://x' });

    expect(transport.post).toHaveBeenCalledWith(
      '/api/v1/secrets/rotate-db-credentials',
      { databaseUrl: 'postgres://x' },
      OPTS
    );
  });

  it('getPlatformPosture should GET /api/v1/platform/posture', async () => {
    const transport = createMockTransport({ governance: {} });
    await new GovernanceResource(transport).getPlatformPosture(AUTH);

    expect(transport.get).toHaveBeenCalledWith('/api/v1/platform/posture', OPTS);
  });

  it('listAuditEvents should serialize only provided filters', async () => {
    const transport = createMockTransport({ count: 0, events: [] });
    await new GovernanceResource(transport).listAuditEvents({
      ...AUTH,
      severity: 'ALERT',
      eventTenantId: 'acme-corp',
      limit: 25,
    });

    expect(transport.get).toHaveBeenCalledWith(
      '/api/v1/audit/events?severity=ALERT&tenantId=acme-corp&limit=25',
      OPTS
    );
  });

  it('listAuditEvents without filters should not append a query string', async () => {
    const transport = createMockTransport({ count: 0, events: [] });
    await new GovernanceResource(transport).listAuditEvents(AUTH);

    expect(transport.get).toHaveBeenCalledWith('/api/v1/audit/events', OPTS);
  });

  it('should be exposed as IdentityServiceClient.governance', () => {
    expect(new IdentityServiceClient({ transport: createMockTransport() }).governance).toBeInstanceOf(
      GovernanceResource
    );
  });
});
