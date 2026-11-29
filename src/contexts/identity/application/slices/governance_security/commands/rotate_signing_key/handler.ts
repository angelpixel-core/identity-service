import crypto from 'crypto';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { resolveRetainedKeysCount } from '@identity/application/slices/governance_security/services/capabilities';
import type { RotateSigningKeyCommand, RotateSigningKeyDeps } from './command';
import type { RotateSigningKeyResult } from './dto';

export type { RotateSigningKeyCommand, RotateSigningKeyDeps } from './command';
export type { RotateSigningKeyResult } from './dto';

/**
 * Command Handler: RotateSigningKey (US-16 & ADR-0009)
 * Genera un nuevo par RSA 2048, ejecuta rollover sin downtime y emite auditoría.
 */
export class RotateSigningKeyCommandHandler {
  constructor(private readonly deps: RotateSigningKeyDeps) {}

  public async execute(cmd: RotateSigningKeyCommand): Promise<RotateSigningKeyResult> {
    const { asymmetricKeyProvider, auditLogger } = this.deps;

    if (typeof asymmetricKeyProvider.rotateKeyPair !== 'function') {
      return {
        statusCode: 501,
        body: {
          error: 'Active asymmetric key provider does not support hot key rollover',
        },
      };
    }

    const previousKeyId = asymmetricKeyProvider.getActiveKeyId();
    const requestedKeyId =
      typeof cmd.keyId === 'string' && cmd.keyId.trim().length > 0
        ? cmd.keyId.trim()
        : `kid_rsa_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const gracePeriodMs =
      typeof cmd.gracePeriodMs === 'number' && cmd.gracePeriodMs > 0
        ? cmd.gracePeriodMs
        : 15 * 60 * 1000;

    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    asymmetricKeyProvider.rotateKeyPair({
      privateKeyPem: privateKey,
      publicKeyPem: publicKey,
      keyId: requestedKeyId,
      gracePeriodMs,
    });

    const activeKeyId = asymmetricKeyProvider.getActiveKeyId();
    const jwks = asymmetricKeyProvider.getPublicKeyJwks();
    const exposedKids = jwks.keys.map((k) => k.kid);
    const retainedKeysCount = resolveRetainedKeysCount(
      asymmetricKeyProvider,
      Math.max(0, jwks.keys.length - 1)
    );

    if (auditLogger) {
      await auditLogger.logEvent({
        eventType: 'SECRET_ROTATION_SUCCESS',
        severity: 'INFO',
        status: 'SUCCESS',
        timestamp: new Date(),
        tenantId: TenantId.ROOT_TENANT_ID,
        actor: {
          userId: cmd.actorUserId,
          type: 'OPERATOR',
          ip: cmd.ip,
        },
        trace: {
          requestId: cmd.requestId,
          correlationId: cmd.correlationId,
        },
        compliance: {
          pciRequirement: '10.2.6',
          soc2Criteria: 'CC6.1',
          retentionCategory: 'AUDIT_IMMUTABLE',
        },
        action: 'rsa_signing_key_rotated',
        ip: cmd.ip,
        metadata: {
          secretType: 'rsa_signing_keypair',
          previousKeyId,
          activeKeyId,
          jwksKeysCount: jwks.keys.length,
          gracePeriodMs,
        },
      });
    }

    return {
      statusCode: 200,
      body: {
        status: 'SUCCESS',
        operation: 'HOT_ASYMMETRIC_KEY_ROLLOVER',
        previousKeyId,
        activeKeyId,
        retainedKeysCount,
        jwksKeysCount: jwks.keys.length,
        exposedKids,
        jwksEndpoint: '/.well-known/jwks.json',
        gracePeriodMs,
        compliance: {
          pciRequirement: '10.2.6',
          soc2Criteria: 'CC6.1',
          auditEventEmitted: 'SECRET_ROTATION_SUCCESS',
        },
        timestamp: new Date().toISOString(),
      },
    };
  }
}
