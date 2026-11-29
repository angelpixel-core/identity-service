import type { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import type { DynamicPostgresPoolManager } from '@identity/infrastructure/persistence/database/dynamic_postgres_pool_manager';

export interface RotateDbCredentialsDeps {
  readonly getPool: () => DynamicPostgresPoolManager | null;
  readonly getDefaultDatabaseUrl: () => string | undefined;
  readonly auditLogger?: SecurityAuditLoggerPort;
}

export interface RotateDbCredentialsCommand {
  readonly databaseUrl?: string;
  readonly actorUserId?: string;
  readonly ip?: string;
  readonly requestId?: string;
  readonly correlationId?: string;
}
