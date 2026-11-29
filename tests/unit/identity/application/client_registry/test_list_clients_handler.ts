import { InMemoryClientApplicationRepository } from '../../../../../src/contexts/identity/infrastructure/persistence/repositories/client_application/in_memory_client_repository';
import { ClientApplication } from '../../../../../src/contexts/identity/domain/entities/client_application/aggregate';
import { ClientId } from '../../../../../src/contexts/identity/domain/value_objects/client_id/value';
import { OriginDomain } from '../../../../../src/contexts/identity/domain/value_objects/origin_domain/value';
import { ListClientsQueryHandler } from '../../../../../src/contexts/identity/application/slices/clients/queries/list_clients/handler';

describe('Unit: US-03 / US-28 ListClientsQueryHandler', () => {
  let clientRepo: InMemoryClientApplicationRepository;
  let handler: ListClientsQueryHandler;

  beforeEach(async () => {
    // repo vacío sin semillas por defecto
    clientRepo = new InMemoryClientApplicationRepository(false);
    handler = new ListClientsQueryHandler(clientRepo);

    // Guardar 3 clientes: 2 en tenant-alpha, 1 en tenant-beta
    await clientRepo.save(
      ClientApplication.create({
        id: 'c-alpha-1',
        clientId: ClientId.create('alpha-store'),
        clientName: 'Alpha Store',
        clientType: 'public',
        allowedOrigins: [OriginDomain.create('https://store.alpha.com')],
        redirectUris: ['https://store.alpha.com/callback'],
        allowedGrantTypes: ['authorization_code'],
        scopes: ['openid', 'profile'],
        tenantId: 'tenant-alpha',
        isActive: true,
      })
    );

    await clientRepo.save(
      ClientApplication.create({
        id: 'c-alpha-2',
        clientId: ClientId.create('alpha-mobile'),
        clientName: 'Alpha Mobile',
        clientType: 'public',
        allowedOrigins: [OriginDomain.create('https://mobile.alpha.com')],
        redirectUris: ['https://mobile.alpha.com/callback'],
        allowedGrantTypes: ['authorization_code'],
        scopes: ['openid'],
        tenantId: 'tenant-alpha',
        isActive: true,
      })
    );

    await clientRepo.save(
      ClientApplication.create({
        id: 'c-beta-1',
        clientId: ClientId.create('beta-billing'),
        clientName: 'Beta Billing',
        clientType: 'confidential',
        clientSecretHash: 'hashed_secret_value_123',
        allowedOrigins: [OriginDomain.create('https://billing.beta.com')],
        redirectUris: ['https://billing.beta.com/callback'],
        allowedGrantTypes: ['client_credentials'],
        scopes: ['billing:read'],
        tenantId: 'tenant-beta',
        isActive: true,
      })
    );
  });

  it('should return only tenant-specific clients when hasExplicitTenantHeader is true and not root operator', async () => {
    const clients = await handler.execute({
      tenantId: 'tenant-alpha',
      hasExplicitTenantHeader: true,
      isRootOperator: false,
    });

    expect(clients).toHaveLength(2);
    expect(clients.map((c) => c.clientId)).toEqual(['alpha-mobile', 'alpha-store']);
    expect(clients.every((c) => c.tenantId === 'tenant-alpha')).toBe(true);
  });

  it('should return empty array when tenant has no registered clients', async () => {
    const clients = await handler.execute({
      tenantId: 'tenant-empty',
      hasExplicitTenantHeader: true,
      isRootOperator: false,
    });

    expect(clients).toHaveLength(0);
  });

  it('should return all clients across tenants when isRootOperator is true', async () => {
    const clients = await handler.execute({
      tenantId: 'tenant-alpha',
      hasExplicitTenantHeader: true,
      isRootOperator: true,
    });

    expect(clients).toHaveLength(3);
    expect(clients.map((c) => c.clientId)).toEqual(['alpha-mobile', 'alpha-store', 'beta-billing']);
  });

  it('should return all clients when hasExplicitTenantHeader is false', async () => {
    const clients = await handler.execute({
      tenantId: 'tenant-alpha',
      hasExplicitTenantHeader: false,
      isRootOperator: false,
    });

    expect(clients).toHaveLength(3);
  });

  it('should transform domain entities to safe view DTOs', async () => {
    const [client] = await handler.execute({
      tenantId: 'tenant-beta',
      hasExplicitTenantHeader: true,
      isRootOperator: false,
    });

    expect(client).toBeDefined();
    expect(client?.clientId).toBe('beta-billing');
    expect(client?.clientName).toBe('Beta Billing');
    expect(client?.clientType).toBe('confidential');
    expect(client?.tenantId).toBe('tenant-beta');
    expect(client?.isActive).toBe(true);
  });
});
