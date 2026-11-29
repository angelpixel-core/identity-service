import { SecurityConfigurationError } from '@identity/infrastructure/persistence/database/postgres_ssl_config';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import type { RotateDbCredentialsCommand, RotateDbCredentialsDeps } from './command';
import type { RotateDbCredentialsResult } from './dto';

export type { RotateDbCredentialsCommand, RotateDbCredentialsDeps } from './command';
export type { RotateDbCredentialsResult } from './dto';

/**
 * Command Handler: RotateDbCredentials (US-16, US-17 & ADR-0009)
 * Ejecuta rotación en caliente sin downtime de credenciales PostgreSQL con guardia anti-downgrade SSL.
 */
export class RotateDbCredentialsCommandHandler {
  constructor(private readonly deps: RotateDbCredentialsDeps) {}

  private resolveCandidateUrl(rawUrl: unknown, getDefaultDatabaseUrl: () => string | undefined): string | undefined {
    return typeof rawUrl === 'string' && rawUrl.trim().length > 0
      ? rawUrl.trim()
      : getDefaultDatabaseUrl();
  }

  private async logSuccessAudit(
    cmd: RotateDbCredentialsCommand,
    previousGeneration: number,
    stats: { generation: number; retiringPoolsCount: number }
  ): Promise<void> {
    if (!this.deps.auditLogger) return;
    await this.deps.auditLogger.logEvent({
      eventType: 'SECRET_ROTATION_SUCCESS',
      severity: 'INFO',
      status: 'SUCCESS',
      timestamp: new Date(),
      tenantId: TenantId.ROOT_TENANT_ID,
      actor: { userId: cmd.actorUserId, type: 'OPERATOR', ip: cmd.ip },
      trace: { requestId: cmd.requestId, correlationId: cmd.correlationId },
      compliance: { pciRequirement: '10.2.6', soc2Criteria: 'CC6.1', retentionCategory: 'AUDIT_IMMUTABLE' },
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

  public async execute(cmd: RotateDbCredentialsCommand): Promise<RotateDbCredentialsResult> {
    const { getPool, getDefaultDatabaseUrl } = this.deps;
    const poolManager = getPool();

    if (!poolManager) {
      return {
        statusCode: 503,
        body: { error: 'Dynamic PostgreSQL pool manager is not active in this runtime mode' },
      };
    }

    const candidateUrl = this.resolveCandidateUrl(cmd.databaseUrl, getDefaultDatabaseUrl);
    if (!candidateUrl) {
      return {
        statusCode: 400,
        body: { error: 'No candidate databaseUrl provided and no active DATABASE_URL configured' },
      };
    }

    const previousGeneration = poolManager.getGeneration();

    try {
      await poolManager.reloadCredentials(candidateUrl);
      const stats = poolManager.getStats();
      await this.logSuccessAudit(cmd, previousGeneration, stats);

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
      return this.handleRotationFailure(rotationErr, cmd, poolManager.getStats().generation);
    }
  }

  private async handleRotationFailure(
    rotationErr: unknown,
    cmd: RotateDbCredentialsCommand,
    activeGeneration: number
  ): Promise<RotateDbCredentialsResult> {
    const errMsg = rotationErr instanceof Error ? rotationErr.message : String(rotationErr);
    const isSslDowngrade = rotationErr instanceof SecurityConfigurationError;
    const reason = isSslDowngrade ? 'SSL_DOWNGRADE_BLOCKED' : 'PREFLIGHT_HEALTHCHECK_FAILED';
    const pciRequirement = isSslDowngrade ? '4.1' : '10.2.6';
    const soc2Criteria = isSslDowngrade ? 'CC6.7' : 'CC6.1';

    if (this.deps.auditLogger) {
      await this.deps.auditLogger.logEvent({
        eventType: 'SECRET_ROTATION_FAILURE',
        severity: isSslDowngrade ? 'CRITICAL' : 'ALERT',
        status: 'FAILURE',
        timestamp: new Date(),
        tenantId: TenantId.ROOT_TENANT_ID,
        actor: { userId: cmd.actorUserId, type: 'OPERATOR', ip: cmd.ip },
        trace: { requestId: cmd.requestId, correlationId: cmd.correlationId },
        compliance: { pciRequirement, soc2Criteria, retentionCategory: 'AUDIT_IMMUTABLE' },
        action: isSslDowngrade ? 'database_ssl_downgrade_blocked' : 'database_credentials_rotation_aborted',
        ip: cmd.ip,
        reason,
        metadata: {
          secretType: 'database_credentials',
          activeGeneration,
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
        activeGeneration,
        reason,
        error: isSslDowngrade
          ? `Anti-Downgrade SSL Guard blocked insecure candidate; active pool Generation ${activeGeneration} preserved without downtime: ${errMsg}`
          : `Pre-flight check failed; active pool Generation ${activeGeneration} preserved without downtime: ${errMsg}`,
        compliance: { pciRequirement, soc2Criteria, auditEventEmitted: 'SECRET_ROTATION_FAILURE' },
        timestamp: new Date().toISOString(),
      },
    };
  }
}
