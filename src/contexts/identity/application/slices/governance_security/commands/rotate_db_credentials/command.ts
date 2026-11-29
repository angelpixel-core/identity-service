import type { SecurityAuditLoggerPort } from '../../../../ports/security/audit_logger_port';
import type { DynamicPostgresPoolManager } from '../../../../../infrastructure/persistence/database/dynamic_postgres_pool_manager';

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
