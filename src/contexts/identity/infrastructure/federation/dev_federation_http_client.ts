import { AsymmetricKeyProviderPort } from '@identity/domain/ports/crypto/asymmetric_key_provider_port';

const DEV_EMAIL_MAP: Record<string, string> = {
  dev_google_jit_2026: 'valeria.mendoza@acme-corp.com',
  dev_google_link_2026: 'lead.architect@acme-corp.com',
  dev_msft_sso_2026: 'carlos.ibanez@acme-corp.com',
  dev_unverified_2026: 'unverified.attacker@acme-corp.com',
};

const DEV_SUB_MAP: Record<string, string> = {
  dev_google_jit_2026: 'google-sub-jit-2026',
  dev_google_link_2026: 'google-sub-linked-2026',
  dev_msft_sso_2026: 'msft-sub-2026',
  dev_unverified_2026: 'google-sub-unverified-2026',
};

const DEV_NAME_MAP: Record<string, string> = {
  dev_google_jit_2026: 'Valeria Mendoza (Google SSO)',
  dev_google_link_2026: 'Sofia Valenzuela (Linked Google)',
  dev_msft_sso_2026: 'Carlos Ibanez (Microsoft Entra)',
  dev_unverified_2026: 'Unverified External Account',
};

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

async function handleDevTokenRequest(
  url: string,
  code: string,
  nonce: string | undefined,
  asymmetricKeyProvider: AsymmetricKeyProviderPort
): Promise<Record<string, unknown>> {
  const isMicrosoft = url.includes('microsoft');
  const idToken = await asymmetricKeyProvider.signToken(
    {
      iss: isMicrosoft ? 'https://login.microsoftonline.com/common/v2.0' : 'https://accounts.google.com',
      aud: isMicrosoft
        ? process.env.MICROSOFT_CLIENT_ID || 'mock-msft-client-id'
        : process.env.GOOGLE_CLIENT_ID || 'mock-google-client-id',
      sub: DEV_SUB_MAP[code] || `dev-sub-${code}`,
      ...(isMicrosoft ? { oid: `oid-${code}` } : {}),
      email: DEV_EMAIL_MAP[code] || `${code}@acme-corp.com`,
      email_verified: code !== 'dev_unverified_2026',
      name: DEV_NAME_MAP[code] || 'Federated Demo User',
      ...(nonce ? { nonce } : {}),
    },
    { expiresIn: 3600 }
  );
  return { id_token: idToken, access_token: `mock_external_access_${code}` };
}

/**
 * Fábrica del cliente HTTP para proveedores OIDC en entornos locales o de prueba.
 * Emula respuestas de Google y Microsoft Entra ID para códigos que empiezan con 'dev_'.
 */
export function createDevFederationHttpClient(
  asymmetricKeyProvider: AsymmetricKeyProviderPort
): ((url: string, init?: RequestInit) => Promise<Record<string, unknown>>) | undefined {
  if (process.env.NODE_ENV === 'production') {
    return undefined;
  }

  return async (url: string, init?: RequestInit): Promise<Record<string, unknown>> => {
    if (url.includes('certs') || url.includes('keys')) {
      return handleDevJwksRequest(url, init, asymmetricKeyProvider);
    }
    if (url.includes('token') && init?.body) {
      const params = new URLSearchParams(String(init.body));
      const code = params.get('code') || '';
      if (code.startsWith('dev_')) {
        return handleDevTokenRequest(url, code, params.get('nonce') || undefined, asymmetricKeyProvider);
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
