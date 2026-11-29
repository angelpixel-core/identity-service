import crypto from 'crypto';
import { JsonWebKeyDto } from '@identity/domain/ports/crypto/asymmetric_key_provider_port';
import { KeyId } from '@identity/domain/value_objects/key_id/value';

export interface RsaKeyAdapterOptions {
  readonly privateKeyPem?: string;
  readonly publicKeyPem?: string;
  readonly keyId?: string;
  readonly defaultExpiresIn?: string | number;
}

export interface RetainedKey {
  readonly keyId: KeyId;
  readonly publicKeyPem: string;
  readonly jwkDto: JsonWebKeyDto;
  readonly expiresAt: number;
}

export function computeRsaThumbprint(publicKeyPem: string): string {
  const cleanKey = publicKeyPem
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const hash = crypto.createHash('sha256').update(cleanKey).digest('hex');
  return `key-${hash.substring(0, 12)}`;
}

export function resolveInitialRsaKeyPair(options?: RsaKeyAdapterOptions): {
  privateKeyPem: string;
  publicKeyPem: string;
  keyId: KeyId;
} {
  if (options?.privateKeyPem && options?.publicKeyPem) {
    try {
      crypto.createPrivateKey(options.privateKeyPem);
      crypto.createPublicKey(options.publicKeyPem);
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      throw new Error(`Invalid RSA PEM keypair: ${errorMsg}`);
    }
    const rawKid = options.keyId ?? computeRsaThumbprint(options.publicKeyPem);
    return {
      privateKeyPem: options.privateKeyPem,
      publicKeyPem: options.publicKeyPem,
      keyId: KeyId.create(rawKid),
    };
  }

  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const rawKid = options?.keyId ?? computeRsaThumbprint(publicKey);
  return {
    privateKeyPem: privateKey,
    publicKeyPem: publicKey,
    keyId: KeyId.create(rawKid),
  };
}
