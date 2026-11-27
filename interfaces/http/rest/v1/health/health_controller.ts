import { Request, Response } from 'express';
import { HealthCheckPort } from '../../../../../src/contexts/shared/domain/health/health_check_port';
import { CacheProviderPort } from '../../../../../src/contexts/identity/application/ports/cache/cache_provider';

export interface SqlPingClient {
  query(sql: string): Promise<unknown>;
}

export interface HealthControllerDeps {
  healthCheckPort?: HealthCheckPort;
  dbHealthCheck?: () => Promise<boolean>;
  cacheHealthCheck?: () => Promise<boolean>;
  keyVaultHealthCheck?: () => Promise<boolean>;
  poolManager?: SqlPingClient | null;
  cacheProvider: CacheProviderPort;
}

/**
 * Controlador HTTP de sondas de salud (Liveness, Readiness y Health diagnóstico) (US-13 & US-14).
 */
export class HealthController {
  constructor(private readonly deps: HealthControllerDeps) {}

  private async evaluateReadiness(): Promise<{
    isHealthy: boolean;
    dbStatus: 'OK' | 'DOWN';
    cacheStatus: 'OK' | 'DOWN';
    keyvaultStatus?: 'OK' | 'DOWN';
  }> {
    let dbStatus: 'OK' | 'DOWN' = 'OK';
    let cacheStatus: 'OK' | 'DOWN' = 'OK';
    let keyvaultStatus: 'OK' | 'DOWN' | undefined;

    try {
      if (this.deps.dbHealthCheck) {
        const dbOk = await this.deps.dbHealthCheck();
        if (!dbOk) {
          dbStatus = 'DOWN';
        }
      } else if (this.deps.poolManager) {
        await this.deps.poolManager.query('SELECT 1');
      }
    } catch {
      dbStatus = 'DOWN';
    }

    try {
      if (this.deps.cacheHealthCheck) {
        const cacheOk = await this.deps.cacheHealthCheck();
        if (!cacheOk) {
          cacheStatus = 'DOWN';
        }
      } else {
        await this.deps.cacheProvider.get('__health_probe__');
      }
    } catch {
      cacheStatus = 'DOWN';
    }

    if (this.deps.keyVaultHealthCheck) {
      try {
        const kvOk = await this.deps.keyVaultHealthCheck();
        keyvaultStatus = kvOk ? 'OK' : 'DOWN';
      } catch {
        keyvaultStatus = 'DOWN';
      }
    }

    const isHealthy =
      dbStatus === 'OK' &&
      cacheStatus === 'OK' &&
      (keyvaultStatus === undefined || keyvaultStatus === 'OK');
    return { isHealthy, dbStatus, cacheStatus, keyvaultStatus };
  }

  public getLiveness = async (req: Request, res: Response): Promise<void> => {
    if (this.deps.healthCheckPort) {
      const report = await this.deps.healthCheckPort.checkLiveness();
      res.status(200).json({
        status: report.status,
        checks: report.checks,
        protocol: req.protocol,
        timestamp: report.timestamp,
      });
      return;
    }

    res.status(200).json({
      status: 'UP',
      checks: {
        liveness: 'OK',
      },
      protocol: req.protocol,
      timestamp: new Date().toISOString(),
    });
  };

  public getReadiness = async (_req: Request, res: Response): Promise<void> => {
    if (this.deps.healthCheckPort) {
      const report = await this.deps.healthCheckPort.checkReadiness();
      const statusCode = report.status === 'DOWN' ? 503 : 200;
      res.status(statusCode).json(report);
      return;
    }

    const { isHealthy, dbStatus, cacheStatus, keyvaultStatus } = await this.evaluateReadiness();
    const statusCode = isHealthy ? 200 : 503;

    res.status(statusCode).json({
      status: isHealthy ? 'UP' : 'DOWN',
      checks: {
        database: dbStatus,
        cache: cacheStatus,
        ...(keyvaultStatus !== undefined ? { keyvault: keyvaultStatus } : {}),
      },
      timestamp: new Date().toISOString(),
    });
  };

  public getHealth = async (_req: Request, res: Response): Promise<void> => {
    if (this.deps.healthCheckPort) {
      const report = await this.deps.healthCheckPort.checkHealth();
      const statusCode = report.status === 'DOWN' ? 503 : 200;
      res.status(statusCode).json(report);
      return;
    }

    const { isHealthy, dbStatus, cacheStatus, keyvaultStatus } = await this.evaluateReadiness();
    const statusCode = isHealthy ? 200 : 503;

    res.status(statusCode).json({
      status: isHealthy ? 'UP' : 'DOWN',
      checks: {
        liveness: 'OK',
        database: dbStatus,
        cache: cacheStatus,
        ...(keyvaultStatus !== undefined ? { keyvault: keyvaultStatus } : {}),
      },
      timestamp: new Date().toISOString(),
    });
  };
}
