import { TenantFederatedProvider } from '../../../../../src/contexts/identity/domain/entities/tenant_federated_provider/entity';
import { DomainValidationError } from '../../../../../src/contexts/identity/domain/exceptions/user/error';
import { ExternalIdentityProviderPort } from '../../../../../src/contexts/identity/domain/ports/federation/external_identity_provider_port';
import { TenantId } from '../../../../../src/contexts/identity/domain/value_objects/tenant_id/value';
import { CompositeTenantFederatedProvidersAdapter } from '../../../../../src/contexts/identity/application/ports/federation/tenant_federated_providers_port';
import { InMemoryTenantFederatedProviderRepository } from '../../../../../src/contexts/identity/infrastructure/persistence/repositories/tenant_federated_provider/in_memory_repository';
import { AesGcmSecretCipher } from '../../../../../src/contexts/identity/infrastructure/security/aes_gcm_secret_cipher';

describe('Unit: US-33 TenantFederatedProvider, AesGcmSecretCipher & CompositePort', () => {
  it('should normalize providerKey, validate HTTPS issuerUrl and omit secret in toSafeDto()', () => {
    const provider = TenantFederatedProvider.create({
      id: 'idp-001',
      tenantId: TenantId.create('acme-corp'),
      providerKey: '  Okta-Corp  ',
      displayName: 'Okta Corporate',
      protocol: 'oidc',
      issuerUrl: 'https://acme.okta.com/oauth2/default',
      clientId: 'okta-client-01',
      encryptedClientSecret: 'v1:iv:tag:cipher',
      scopes: ['openid', 'email', 'openid'],
    });

    expect(provider.getProviderKey()).toBe('okta-corp');
    expect(provider.getScopes()).toEqual(['openid', 'email']);

    const dto = provider.toSafeDto();
    expect(dto.hasClientSecret).toBe(true);
    expect((dto as unknown as Record<string, unknown>).encryptedClientSecret).toBeUndefined();
    expect((dto as unknown as Record<string, unknown>).clientSecret).toBeUndefined();

    expect(() =>
      TenantFederatedProvider.create({
        id: 'idp-002',
        tenantId: TenantId.create('acme-corp'),
        providerKey: 'okta-corp',
        displayName: 'Okta Insecure',
        protocol: 'oidc',
        issuerUrl: 'http://acme.okta.com/oauth2/default',
        clientId: 'okta-client-01',
        encryptedClientSecret: 'v1:iv:tag:cipher',
      })
    ).toThrow(DomainValidationError);
  });

  it('should encrypt with random IV and fail decryption when auth tag is tampered', () => {
    const cipher = new AesGcmSecretCipher('unit_test_master_key_32_bytes_long!');
    const rawSecret = 'super_secret_okta_client_value_2026';
    const enc1 = cipher.encrypt(rawSecret);
    const enc2 = cipher.encrypt(rawSecret);

    expect(enc1).not.toBe(enc2);
    expect(enc1.startsWith('v1:')).toBe(true);
    expect(cipher.decrypt(enc1)).toBe(rawSecret);
    expect(cipher.decrypt(enc2)).toBe(rawSecret);

    const parts = enc1.split(':');
    const tamperedTag = Buffer.from(parts[2]!, 'base64');
    tamperedTag[0] = (tamperedTag[0] ?? 0) ^ 0xff;
    const tampered = [parts[0], parts[1], tamperedTag.toString('base64'), parts[3]].join(':');

    expect(() => cipher.decrypt(tampered)).toThrow();
  });

  it('should merge default global providers and enabled tenant providers without exposing secrets', async () => {
    const repo = new InMemoryTenantFederatedProviderRepository();
    await repo.save(
      TenantFederatedProvider.create({
        id: 'idp-003',
        tenantId: TenantId.create('acme-corp'),
        providerKey: 'slack',
        displayName: 'Slack Workspace',
        protocol: 'oauth2',
        issuerUrl: 'https://slack.com',
        clientId: 'slack-cid',
        encryptedClientSecret: 'v1:iv:tag:cipher',
        enabled: true,
      })
    );

    const defaultGoogle = { providerId: 'google' } as ExternalIdentityProviderPort;
    const composite = new CompositeTenantFederatedProvidersAdapter([defaultGoogle], repo);

    const acmeProviders = await composite.listForTenant('acme-corp');
    expect(acmeProviders).toEqual([
      { id: 'google', displayName: 'Google', protocol: 'oidc' },
      { id: 'slack', displayName: 'Slack Workspace', protocol: 'oauth2' },
    ]);

    const otherProviders = await composite.listForTenant('beta-corp');
    expect(otherProviders).toEqual([{ id: 'google', displayName: 'Google', protocol: 'oidc' }]);
  });

  it('should reconstitute existing TenantFederatedProvider correctly', () => {
    const createdAt = new Date(Date.now() - 20000);
    const updatedAt = new Date(Date.now() - 10000);

    const provider = TenantFederatedProvider.reconstitute({
      id: 'idp-recon-01',
      tenantId: TenantId.create('acme-corp'),
      providerKey: 'auth0-enterprise',
      displayName: 'Auth0 Enterprise',
      protocol: 'oidc',
      issuerUrl: 'https://acme.auth0.com/',
      authorizationEndpoint: 'https://acme.auth0.com/authorize',
      tokenEndpoint: 'https://acme.auth0.com/oauth/token',
      jwksUri: 'https://acme.auth0.com/.well-known/jwks.json',
      clientId: 'auth0-client-id',
      encryptedClientSecret: 'v1:iv:tag:cipher_recon',
      scopes: ['openid', 'profile'],
      enabled: false,
      createdAt,
      updatedAt,
    });

    expect(provider.getId()).toBe('idp-recon-01');
    expect(provider.getTenantId().getValue()).toBe('acme-corp');
    expect(provider.getProviderKey()).toBe('auth0-enterprise');
    expect(provider.getDisplayName()).toBe('Auth0 Enterprise');
    expect(provider.getProtocol()).toBe('oidc');
    expect(provider.getIssuerUrl()).toBe('https://acme.auth0.com/');
    expect(provider.getAuthorizationEndpoint()).toBe('https://acme.auth0.com/authorize');
    expect(provider.getTokenEndpoint()).toBe('https://acme.auth0.com/oauth/token');
    expect(provider.getJwksUri()).toBe('https://acme.auth0.com/.well-known/jwks.json');
    expect(provider.getClientId()).toBe('auth0-client-id');
    expect(provider.getEncryptedClientSecret()).toBe('v1:iv:tag:cipher_recon');
    expect(provider.getScopes()).toEqual(['openid', 'profile']);
    expect(provider.isEnabled()).toBe(false);
    expect(provider.getCreatedAt()).toBe(createdAt);
    expect(provider.getUpdatedAt()).toBe(updatedAt);
  });

  it('should update mutable fields and reject invalid values in update()', () => {
    const provider = TenantFederatedProvider.create({
      id: 'idp-upd-01',
      tenantId: TenantId.create('acme-corp'),
      providerKey: 'gitlab-corp',
      displayName: 'GitLab Corp',
      protocol: 'oauth2',
      issuerUrl: 'https://gitlab.com',
      clientId: 'gitlab-client-id',
      encryptedClientSecret: 'v1:iv:tag:cipher_gl',
    });

    const initialUpdatedAt = provider.getUpdatedAt();

    provider.update({
      displayName: 'GitLab Enterprise',
      protocol: 'oidc',
      issuerUrl: 'https://gitlab.example.com',
      authorizationEndpoint: 'https://gitlab.example.com/oauth/authorize',
      tokenEndpoint: 'https://gitlab.example.com/oauth/token',
      jwksUri: 'https://gitlab.example.com/oauth/discovery/keys',
      clientId: 'new-client-id',
      encryptedClientSecret: 'v1:iv:tag:new_cipher',
      scopes: ['read_user', 'openid'],
      enabled: false,
    });

    expect(provider.getDisplayName()).toBe('GitLab Enterprise');
    expect(provider.getProtocol()).toBe('oidc');
    expect(provider.getIssuerUrl()).toBe('https://gitlab.example.com');
    expect(provider.getAuthorizationEndpoint()).toBe('https://gitlab.example.com/oauth/authorize');
    expect(provider.getTokenEndpoint()).toBe('https://gitlab.example.com/oauth/token');
    expect(provider.getJwksUri()).toBe('https://gitlab.example.com/oauth/discovery/keys');
    expect(provider.getClientId()).toBe('new-client-id');
    expect(provider.getEncryptedClientSecret()).toBe('v1:iv:tag:new_cipher');
    expect(provider.getScopes()).toEqual(['read_user', 'openid']);
    expect(provider.isEnabled()).toBe(false);
    expect(provider.getUpdatedAt().getTime()).toBeGreaterThanOrEqual(initialUpdatedAt.getTime());

    // Validation rejections
    expect(() => provider.update({ displayName: '   ' })).toThrow(DomainValidationError);
    expect(() => provider.update({ clientId: '   ' })).toThrow(DomainValidationError);
    expect(() => provider.update({ protocol: 'saml' as unknown as 'oidc' })).toThrow(DomainValidationError);
    expect(() => provider.update({ issuerUrl: 'ftp://not-https.com' })).toThrow(DomainValidationError);
  });
});
