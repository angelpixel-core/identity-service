import { Request, Response } from 'express';
import { MetricsPort } from '../../../../../src/contexts/shared/domain/telemetry/metrics_port';

/**
 * Controlador HTTP para exportación de métricas Prometheus / OpenMetrics (US-21).
 */
export class MetricsController {
  constructor(private readonly metricsAdapter: MetricsPort) {}

  public getMetrics = async (_req: Request, res: Response): Promise<void> => {
    try {
      const metrics = await this.metricsAdapter.getMetrics();
      res.setHeader('Content-Type', this.metricsAdapter.getMetricsContentType());
      res.status(200).send(metrics);
    } catch {
      res.status(500).send('# Error exporting metrics\n');
    }
  };
}
