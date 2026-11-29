import type { GetSecretsStatusDeps } from './query';
import { resolveRetainedKeysCount } from '@identity/application/slices/governance_security/services/capabilities';

export type { GetSecretsStatusDeps, GetSecretsStatusQuery } from './query';
export type { GetSecretsStatusResult, SecretsStatusDTO } from './dto';

/**
 * Query Handler: GetSecretsStatus (US-16 & ADR-0009)
 * Expone el estado de las claves asimétricas activas/retenidas y del pool dinámico de PostgreSQL.
 */
export class GetSecretsStatusQueryHandler {
  constructor(private readonly deps: GetSecretsStatusDeps) {}

  private buildSslSummary(
    sslOpts: { enabled?: boolean; minVersion?: string; rejectUnauthorized?: boolean; ca?: unknown; caPath?: string } | undefined
  ): Record<string, unknown> {
    const safeOpts = sslOpts ?? {};
    const caConfigured = Boolean(
      safeOpts.ca || safeOpts.caPath || process.env.DATABASE_SSL_CA || process.env.DATABASE_SSL_CA_PATH
    );
    return {
      enabled: Boolean(safeOpts.enabled),
      minVersion: safeOpts.minVersion ?? 'TLSv1.2',
      rejectUnauthorized: safeOpts.rejectUnauthorized ?? true,
      caConfigured,
    };
  }

  private buildDatabasePoolStatus(): Record<string, unknown> {
    const poolManager = this.deps.getPool();
    const dbStats = poolManager ? poolManager.getStats() : null;
    if (!dbStats) {
      return { mode: 'IN_MEMORY_FALLBACK', activeGeneration: 0, retiringPoolsCount: 0 };
    }
    const sslOpts = poolManager?.getSslOptions?.();
    return {
      mode: 'DYNAMIC_POSTGRES_POOL',
      activeGeneration: dbStats.generation,
      retiringPoolsCount: dbStats.retiringPoolsCount,
      totalConnections: dbStats.activePoolTotalCount ?? 0,
      idleConnections: dbStats.activePoolIdleCount ?? 0,
      waitingClients: dbStats.activePoolWaitingCount ?? 0,
      ssl: this.buildSslSummary(sslOpts),
    };
  }

  public async execute(): Promise<Record<string, unknown>> {
    const { asymmetricKeyProvider } = this.deps;
    const jwks = asymmetricKeyProvider.getPublicKeyJwks();
    const exposedKids = jwks.keys.map((k) => k.kid);
    const activeKeyId = asymmetricKeyProvider.getActiveKeyId();
    const retainedKeysCount = resolveRetainedKeysCount(
      asymmetricKeyProvider,
      Math.max(0, jwks.keys.length - 1)
    );

    return {
      status: 'ACTIVE',
      signingKeys: {
        activeKeyId,
        retainedKeysCount,
        jwksKeysCount: jwks.keys.length,
        exposedKids,
        jwksEndpoint: '/.well-known/jwks.json',
      },
      databasePool: this.buildDatabasePoolStatus(),
      timestamp: new Date().toISOString(),
    };
  }
}
