import { Request, Response } from 'express';
import { HealthCheckPort } from '../../../../../src/contexts/shared/domain/health/health_check_port';
import { CacheProviderPort } from '../../../../../src/contexts/identity/application/ports/cache/cache_provider_port';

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

  private async probeDatabase(): Promise<'OK' | 'DOWN'> {
    try {
      if (this.deps.dbHealthCheck) {
        return (await this.deps.dbHealthCheck()) ? 'OK' : 'DOWN';
      }
      if (this.deps.poolManager) {
        await this.deps.poolManager.query('SELECT 1');
      }
      return 'OK';
    } catch {
      return 'DOWN';
    }
  }

  private async probeCache(): Promise<'OK' | 'DOWN'> {
    try {
      if (this.deps.cacheHealthCheck) {
        return (await this.deps.cacheHealthCheck()) ? 'OK' : 'DOWN';
      }
      await this.deps.cacheProvider.get('__health_probe__');
      return 'OK';
    } catch {
      return 'DOWN';
    }
  }

  private async probeKeyVault(): Promise<'OK' | 'DOWN' | undefined> {
    if (!this.deps.keyVaultHealthCheck) return undefined;
    try {
      return (await this.deps.keyVaultHealthCheck()) ? 'OK' : 'DOWN';
    } catch {
      return 'DOWN';
    }
  }

  private async evaluateReadiness() {
    const dbStatus = await this.probeDatabase();
    const cacheStatus = await this.probeCache();
    const keyvaultStatus = await this.probeKeyVault();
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
      checks: { liveness: 'OK' },
      protocol: req.protocol,
      timestamp: new Date().toISOString(),
    });
  };

  public getReadiness = async (_req: Request, res: Response): Promise<void> => {
    if (this.deps.healthCheckPort) {
      const report = await this.deps.healthCheckPort.checkReadiness();
      res.status(report.status === 'DOWN' ? 503 : 200).json(report);
      return;
    }

    const { isHealthy, dbStatus, cacheStatus, keyvaultStatus } = await this.evaluateReadiness();
    res.status(isHealthy ? 200 : 503).json({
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
      res.status(report.status === 'DOWN' ? 503 : 200).json(report);
      return;
    }

    const { isHealthy, dbStatus, cacheStatus, keyvaultStatus } = await this.evaluateReadiness();
    res.status(isHealthy ? 200 : 503).json({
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
