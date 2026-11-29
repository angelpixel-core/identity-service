import type { AsymmetricKeyProviderPort } from '../../../../../domain/ports/crypto/asymmetric_key_provider_port';
import type { DynamicPostgresPoolManager } from '../../../../../infrastructure/persistence/database/dynamic_postgres_pool_manager';

export interface GetSecretsStatusDeps {
  readonly asymmetricKeyProvider: AsymmetricKeyProviderPort;
  readonly getPool: () => DynamicPostgresPoolManager | null;
}

export interface GetSecretsStatusQuery {}
