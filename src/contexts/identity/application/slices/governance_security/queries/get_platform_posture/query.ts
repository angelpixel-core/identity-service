import type { AsymmetricKeyProviderPort } from '@identity/domain/ports/crypto/asymmetric_key_provider_port';
import type { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import type { DynamicPostgresPoolManager } from '@identity/infrastructure/persistence/database/dynamic_postgres_pool_manager';

export interface GetPlatformPostureDeps {
  readonly asymmetricKeyProvider: AsymmetricKeyProviderPort;
  readonly getPool: () => DynamicPostgresPoolManager | null;
  readonly auditLogger: SecurityAuditLoggerPort;
}

export interface GetPlatformPostureQuery {
  readonly userId: string | null;
  readonly tenantId: string | null;
  readonly roles: string[];
  readonly traceparent: string | null;
  readonly requestId: string | null;
}
