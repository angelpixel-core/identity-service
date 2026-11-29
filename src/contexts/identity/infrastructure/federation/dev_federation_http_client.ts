import { AsymmetricKeyProviderPort } from '@identity/domain/ports/crypto/asymmetric_key_provider_port';

export interface DevFederationFixture {
  readonly sub?: string;
  readonly email?: string;
  readonly emailVerified?: boolean;
  readonly name?: string;
}

export interface CreateDevFederationHttpClientOptions {
  readonly fixtures?: Record<string, DevFederationFixture>;
}

function loadEnvFixtures(): Record<string, DevFederationFixture> {
  const raw = process.env.DEV_FEDERATION_FIXTURES_JSON;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, DevFederationFixture>) : {};
  } catch {
    return {};
  }
}

async function handleDevJwksRequest(
  url: string,
  init: RequestInit | undefined,
  asymmetricKeyProvider: AsymmetricKeyProviderPort
): Promise<Record<string, unknown>> {
  const localJwks = (await asymmetricKeyProvider.getPublicKeyJwks()) as Record<string, unknown> & { keys?: unknown[] };
  const isLiveGoogle = url.includes('google') && Boolean(process.env.GOOGLE_CLIENT_ID);
  const isLiveMicrosoft = url.includes('microsoft') && Boolean(process.env.MICROSOFT_CLIENT_ID);
  if (isLiveGoogle || isLiveMicrosoft) {
    const res = await fetch(url, init);
    if (res.ok) {
      const remoteJwks = (await res.json()) as { keys?: unknown[] };
      return { ...remoteJwks, keys: [...(remoteJwks.keys ?? []), ...(localJwks.keys ?? [])] };
    }
  }
  return localJwks;
}

function resolveDevFixtureClaims(code: string, fixture?: DevFederationFixture) {
  const f = fixture ?? {};
  return {
    sub: f.sub || `dev-sub-${code}`,
    email: f.email || `${code}@acme-corp.com`,
    email_verified: f.emailVerified ?? !code.includes('unverified'),
    name: f.name || 'Federated Demo User',
  };
}

async function handleDevTokenRequest(
  url: string,
  code: string,
  nonce: string | undefined,
  asymmetricKeyProvider: AsymmetricKeyProviderPort,
  fixtures: Record<string, DevFederationFixture>
): Promise<Record<string, unknown>> {
  const isMicrosoft = url.includes('microsoft');
  const claims = resolveDevFixtureClaims(code, fixtures[code]);
  const idToken = await asymmetricKeyProvider.signToken(
    {
      iss: isMicrosoft ? 'https://login.microsoftonline.com/common/v2.0' : 'https://accounts.google.com',
      aud: isMicrosoft
        ? process.env.MICROSOFT_CLIENT_ID || 'mock-msft-client-id'
        : process.env.GOOGLE_CLIENT_ID || 'mock-google-client-id',
      ...(isMicrosoft ? { oid: `oid-${code}` } : {}),
      ...claims,
      ...(nonce ? { nonce } : {}),
    },
    { expiresIn: 3600 }
  );
  return { id_token: idToken, access_token: `mock_external_access_${code}` };
}

/**
 * Fábrica del cliente HTTP para proveedores OIDC en entornos locales o de prueba.
 * Emula respuestas OIDC para códigos `dev_*` usando fixtures inyectables o derivación determinista.
 */
export function createDevFederationHttpClient(
  asymmetricKeyProvider: AsymmetricKeyProviderPort,
  options?: CreateDevFederationHttpClientOptions
): ((url: string, init?: RequestInit) => Promise<Record<string, unknown>>) | undefined {
  if (process.env.NODE_ENV === 'production') {
    return undefined;
  }

  const fixtures: Record<string, DevFederationFixture> = {
    ...loadEnvFixtures(),
    ...(options?.fixtures ?? {}),
  };

  return async (url: string, init?: RequestInit): Promise<Record<string, unknown>> => {
    if (url.includes('certs') || url.includes('keys')) {
      return handleDevJwksRequest(url, init, asymmetricKeyProvider);
    }
    if (url.includes('token') && init?.body) {
      const params = new URLSearchParams(String(init.body));
      const code = params.get('code') || '';
      if (code.startsWith('dev_')) {
        return handleDevTokenRequest(
          url,
          code,
          params.get('nonce') || undefined,
          asymmetricKeyProvider,
          fixtures
        );
      }
    }
    const res = await fetch(url, init);
    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`HTTP ${res.status} from ${url}: ${errorText}`);
    }
    return (await res.json()) as Record<string, unknown>;
  };
}
