import type { SecurityAuditLoggerPort } from '../../ports/security/audit_logger_port';
import type { DynamicPostgresPoolManager } from '../../../infrastructure/persistence/database/dynamic_postgres_pool_manager';
import { SecurityConfigurationError } from '../../../infrastructure/persistence/database/postgres_ssl_config';
import { TenantId } from '../../../domain/value_objects/tenant_id/value';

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

export interface RotateDbCredentialsResult {
  readonly statusCode: number;
  readonly body: Record<string, unknown>;
}

/**
 * Command Handler: RotateDbCredentials (US-16, US-17 & ADR-0009)
 * Ejecuta rotación en caliente sin downtime de credenciales PostgreSQL con guardia anti-downgrade SSL.
 */
export class RotateDbCredentialsCommandHandler {
  constructor(private readonly deps: RotateDbCredentialsDeps) {}

  public async execute(cmd: RotateDbCredentialsCommand): Promise<RotateDbCredentialsResult> {
    const { getPool, getDefaultDatabaseUrl, auditLogger } = this.deps;
    const poolManager = getPool();

    if (!poolManager) {
      return {
        statusCode: 503,
        body: {
          error: 'Dynamic PostgreSQL pool manager is not active in this runtime mode',
        },
      };
    }

    const candidateUrl =
      typeof cmd.databaseUrl === 'string' && cmd.databaseUrl.trim().length > 0
        ? cmd.databaseUrl.trim()
        : getDefaultDatabaseUrl();

    if (!candidateUrl) {
      return {
        statusCode: 400,
        body: {
          error: 'No candidate databaseUrl provided and no active DATABASE_URL configured',
        },
      };
    }

    const previousGeneration = poolManager.getGeneration();

    try {
      await poolManager.reloadCredentials(candidateUrl);
      const stats = poolManager.getStats();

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
          action: 'database_credentials_rotated',
          ip: cmd.ip,
          metadata: {
            secretType: 'database_credentials',
            previousGeneration,
            activeGeneration: stats.generation,
            retiringPoolsCount: stats.retiringPoolsCount,
          },
        });
      }

      return {
        statusCode: 200,
        body: {
          status: 'SUCCESS',
          operation: 'ZERO_DOWNTIME_DB_POOL_SWAP',
          previousGeneration,
          activeGeneration: stats.generation,
          retiringPoolsCount: stats.retiringPoolsCount,
          swapType: 'ATOMIC_POINTER_SWAP',
          compliance: {
            pciRequirement: '10.2.6',
            soc2Criteria: 'CC6.1',
            auditEventEmitted: 'SECRET_ROTATION_SUCCESS',
          },
          timestamp: new Date().toISOString(),
        },
      };
    } catch (rotationErr: unknown) {
      const errMsg = rotationErr instanceof Error ? rotationErr.message : String(rotationErr);
      const stats = poolManager.getStats();
      const isSslDowngrade = rotationErr instanceof SecurityConfigurationError;

      if (auditLogger) {
        await auditLogger.logEvent({
          eventType: 'SECRET_ROTATION_FAILURE',
          severity: isSslDowngrade ? 'CRITICAL' : 'ALERT',
          status: 'FAILURE',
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
            pciRequirement: isSslDowngrade ? '4.1' : '10.2.6',
            soc2Criteria: isSslDowngrade ? 'CC6.7' : 'CC6.1',
            retentionCategory: 'AUDIT_IMMUTABLE',
          },
          action: isSslDowngrade
            ? 'database_ssl_downgrade_blocked'
            : 'database_credentials_rotation_aborted',
          ip: cmd.ip,
          reason: isSslDowngrade ? 'SSL_DOWNGRADE_BLOCKED' : 'PREFLIGHT_HEALTHCHECK_FAILED',
          metadata: {
            secretType: 'database_credentials',
            activeGeneration: stats.generation,
            failSafePreserved: true,
            error: errMsg,
          },
        });
      }

      return {
        statusCode: 422,
        body: {
          status: isSslDowngrade ? 'BLOCKED_ANTI_DOWNGRADE' : 'FAILED_SAFE',
          operation: 'ZERO_DOWNTIME_DB_POOL_SWAP',
          failSafePreserved: true,
          activeGeneration: stats.generation,
          reason: isSslDowngrade ? 'SSL_DOWNGRADE_BLOCKED' : 'PREFLIGHT_HEALTHCHECK_FAILED',
          error: isSslDowngrade
            ? `Anti-Downgrade SSL Guard blocked insecure candidate; active pool Generation ${stats.generation} preserved without downtime: ${errMsg}`
            : `Pre-flight check failed; active pool Generation ${stats.generation} preserved without downtime: ${errMsg}`,
          compliance: {
            pciRequirement: isSslDowngrade ? '4.1' : '10.2.6',
            soc2Criteria: isSslDowngrade ? 'CC6.7' : 'CC6.1',
            auditEventEmitted: 'SECRET_ROTATION_FAILURE',
          },
          timestamp: new Date().toISOString(),
        },
      };
    }
  }
}
