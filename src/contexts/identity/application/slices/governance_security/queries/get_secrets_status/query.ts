import type { AsymmetricKeyProviderPort } from '@identity/domain/ports/crypto/asymmetric_key_provider_port';
import type { DynamicPostgresPoolManager } from '@identity/infrastructure/persistence/database/dynamic_postgres_pool_manager';

export interface GetSecretsStatusDeps {
  readonly asymmetricKeyProvider: AsymmetricKeyProviderPort;
  readonly getPool: () => DynamicPostgresPoolManager | null;
}

export interface GetSecretsStatusQuery {}
