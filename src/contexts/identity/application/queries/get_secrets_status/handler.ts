import type { AsymmetricKeyProviderPort } from '../../../domain/ports/crypto/asymmetric_key_provider_port';
import type { DynamicPostgresPoolManager } from '../../../infrastructure/persistence/database/dynamic_postgres_pool_manager';

export interface GetSecretsStatusDeps {
  readonly asymmetricKeyProvider: AsymmetricKeyProviderPort;
  readonly getPool: () => DynamicPostgresPoolManager | null;
}

/**
 * Query Handler: GetSecretsStatus (US-16 & ADR-0009)
 * Expone el estado de las claves asimétricas activas/retenidas y del pool dinámico de PostgreSQL.
 */
export class GetSecretsStatusQueryHandler {
  constructor(private readonly deps: GetSecretsStatusDeps) {}

  public async execute(): Promise<Record<string, unknown>> {
    const { asymmetricKeyProvider, getPool } = this.deps;
    const jwks = asymmetricKeyProvider.getPublicKeyJwks();
    const exposedKids = jwks.keys.map((k) => k.kid);
    const activeKeyId = asymmetricKeyProvider.getActiveKeyId();
    const retainedKeysCount =
      typeof (asymmetricKeyProvider as any).getRetainedKeysCount === 'function'
        ? (asymmetricKeyProvider as any).getRetainedKeysCount()
        : Math.max(0, jwks.keys.length - 1);

    const poolManager = getPool();
    const dbStats = poolManager ? poolManager.getStats() : null;
    const sslOpts =
      poolManager && typeof poolManager.getSslOptions === 'function'
        ? poolManager.getSslOptions()
        : undefined;

    return {
      status: 'ACTIVE',
      signingKeys: {
        activeKeyId,
        retainedKeysCount,
        jwksKeysCount: jwks.keys.length,
        exposedKids,
        jwksEndpoint: '/.well-known/jwks.json',
      },
      databasePool: dbStats
        ? {
            mode: 'DYNAMIC_POSTGRES_POOL',
            activeGeneration: dbStats.generation,
            retiringPoolsCount: dbStats.retiringPoolsCount,
            totalConnections: dbStats.activePoolTotalCount ?? 0,
            idleConnections: dbStats.activePoolIdleCount ?? 0,
            waitingClients: dbStats.activePoolWaitingCount ?? 0,
            ssl: {
              enabled: Boolean(sslOpts?.enabled),
              minVersion: sslOpts?.minVersion ?? 'TLSv1.2',
              rejectUnauthorized: sslOpts?.rejectUnauthorized ?? true,
              caConfigured: Boolean(
                sslOpts?.ca ||
                  sslOpts?.caPath ||
                  process.env.DATABASE_SSL_CA ||
                  process.env.DATABASE_SSL_CA_PATH
              ),
            },
          }
        : {
            mode: 'IN_MEMORY_FALLBACK',
            activeGeneration: 0,
            retiringPoolsCount: 0,
          },
      timestamp: new Date().toISOString(),
    };
  }
}
