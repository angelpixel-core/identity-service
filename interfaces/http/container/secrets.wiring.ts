import fs from 'fs';
import type { Express } from 'express';
import {
  DynamicPostgresPoolManager,
  PostgresSslOptions,
} from '../../../src/contexts/identity/infrastructure/persistence/database/dynamic_postgres_pool_manager';
import { SecretWatcherService } from '../../../src/contexts/identity/infrastructure/security/secret_watcher_service';
import type { SecurityAuditLoggerPort } from '../../../src/contexts/identity/application/ports/security/audit_logger_port';
import type { AsymmetricKeyProviderPort } from '../../../src/contexts/identity/domain/ports/crypto/asymmetric_key_provider_port';
import { RsaKeyAdapter } from '../../../src/contexts/identity/infrastructure/security/rsa_key_adapter';
import type { AppDependencies } from './types';

export function resolveSecretWatcher(
  deps: AppDependencies | undefined,
  auditLogger: SecurityAuditLoggerPort
): SecretWatcherService | undefined {
  if (deps?.secretWatcher) {
    return deps.secretWatcher;
  }
  const secretsDir =
    deps?.secretsMountPath ||
    process.env.SECRETS_MOUNT_PATH ||
    (fs.existsSync('/mnt/secrets-store') ? '/mnt/secrets-store' : undefined);

  return secretsDir ? new SecretWatcherService({ secretsDir, auditLogger }) : undefined;
}

function buildDbSslOptions(deps?: AppDependencies): PostgresSslOptions {
  if (deps?.sslOptions) {
    return deps.sslOptions;
  }
  return {
    enabled:
      process.env.DATABASE_SSL_ENABLED !== undefined
        ? process.env.DATABASE_SSL_ENABLED === 'true'
        : undefined,
    ca: process.env.DATABASE_SSL_CA,
    caPath: process.env.DATABASE_SSL_CA_PATH,
    minVersion: (process.env.DATABASE_SSL_MIN_VERSION as 'TLSv1.2' | 'TLSv1.3') || undefined,
  };
}

function hasExplicitSslConfig(deps?: AppDependencies): boolean {
  return Boolean(
    deps?.sslOptions ||
      process.env.DATABASE_SSL_ENABLED !== undefined ||
      process.env.DATABASE_SSL_CA ||
      process.env.DATABASE_SSL_CA_PATH
  );
}

export function resolveDatabaseRuntime(
  app: Express,
  deps: AppDependencies | undefined,
  secretWatcher: SecretWatcherService | undefined,
  isTestEnv: boolean
): {
  resolvedDbUrl?: string;
  dbSslOptions: PostgresSslOptions;
  poolManager: DynamicPostgresPoolManager | null;
  getPool: () => DynamicPostgresPoolManager | null;
} {
  const resolvedDbUrl =
    process.env.DATABASE_URL || secretWatcher?.readSecret('database-url') || undefined;
  const dbSslOptions = buildDbSslOptions(deps);
  const explicitSsl = hasExplicitSslConfig(deps);

  let poolManager: DynamicPostgresPoolManager | null = deps?.poolManager ?? null;
  const getPool = (): DynamicPostgresPoolManager | null => {
    const canAutoCreate = !isTestEnv || explicitSsl || process.env.FORCE_POSTGRES_POOL === 'true';
    if (!poolManager && resolvedDbUrl && canAutoCreate) {
      poolManager = new DynamicPostgresPoolManager({
        connectionString: resolvedDbUrl,
        sslOptions: dbSslOptions,
      });
      app.locals.poolManager = poolManager;
    }
    return poolManager;
  };

  getPool();
  return { resolvedDbUrl, dbSslOptions, poolManager, getPool };
}

function readSecretFallback(
  envValue: string | undefined,
  secretWatcher: SecretWatcherService | undefined,
  secretName: string
): string | undefined {
  return envValue || secretWatcher?.readSecret(secretName) || undefined;
}

export function resolveAsymmetricKeyProvider(
  deps: AppDependencies | undefined,
  secretWatcher: SecretWatcherService | undefined
): AsymmetricKeyProviderPort {
  if (deps?.asymmetricKeyProvider) {
    return deps.asymmetricKeyProvider;
  }
  return new RsaKeyAdapter({
    privateKeyPem: readSecretFallback(process.env.RSA_PRIVATE_KEY_PEM, secretWatcher, 'jwt-private-key'),
    publicKeyPem: readSecretFallback(process.env.RSA_PUBLIC_KEY_PEM, secretWatcher, 'jwt-public-key'),
    keyId: readSecretFallback(process.env.RSA_KEY_ID, secretWatcher, 'jwt-key-id'),
  });
}

async function reloadDatabasePassword(
  poolManager: DynamicPostgresPoolManager,
  newPassword: string,
  resolvedDbUrl: string | undefined
): Promise<void> {
  const trimmed = newPassword.trim();
  const currentUrl = resolvedDbUrl || process.env.DATABASE_URL;
  if (!currentUrl) {
    await poolManager.reloadCredentials({ password: trimmed });
    return;
  }
  try {
    const parsed = new URL(currentUrl);
    parsed.password = trimmed;
    await poolManager.reloadCredentials(parsed.toString());
  } catch {
    await poolManager.reloadCredentials({ password: trimmed });
  }
}

async function rotateJwtKeyPairFromSecrets(
  secretWatcher: SecretWatcherService,
  asymmetricKeyProvider: AsymmetricKeyProviderPort,
  auditLogger: SecurityAuditLoggerPort
): Promise<void> {
  const privPem = secretWatcher.readSecret('jwt-private-key');
  const pubPem = secretWatcher.readSecret('jwt-public-key');
  const kid = secretWatcher.readSecret('jwt-key-id') ?? undefined;

  if (!privPem || !pubPem || typeof asymmetricKeyProvider.rotateKeyPair !== 'function') {
    return;
  }
  try {
    asymmetricKeyProvider.rotateKeyPair({ privateKeyPem: privPem, publicKeyPem: pubPem, keyId: kid });
  } catch (err) {
    await auditLogger.logEvent({
      eventType: 'secret_rotation_failure',
      timestamp: new Date(),
      metadata: {
        target: 'jwt-keypair',
        error: err instanceof Error ? err.message : String(err),
      },
    });
  }
}

export function attachSecretWatcherListeners(params: {
  secretWatcher: SecretWatcherService | undefined;
  auditLogger: SecurityAuditLoggerPort;
  getPool: () => DynamicPostgresPoolManager | null;
  resolvedDbUrl: string | undefined;
  asymmetricKeyProvider: AsymmetricKeyProviderPort;
  enableSecretWatcher?: boolean;
}): void {
  const { secretWatcher, auditLogger, getPool, resolvedDbUrl, asymmetricKeyProvider } = params;
  if (!secretWatcher) {
    return;
  }

  secretWatcher.onSecretChanged('database-url', async (newUrl) => {
    const pm = getPool();
    if (pm) await pm.reloadCredentials(newUrl.trim());
  });

  secretWatcher.onSecretChanged('database-password', async (newPassword) => {
    const pm = getPool();
    if (pm) await reloadDatabasePassword(pm, newPassword, resolvedDbUrl);
  });

  const handleKeyRotation = () =>
    rotateJwtKeyPairFromSecrets(secretWatcher, asymmetricKeyProvider, auditLogger);

  secretWatcher.onSecretChanged('jwt-private-key', handleKeyRotation);
  secretWatcher.onSecretChanged('jwt-public-key', handleKeyRotation);

  if (params.enableSecretWatcher) {
    void secretWatcher.start();
  }
}
