import dotenv from 'dotenv';
if (process.env.NODE_ENV !== 'test' && !process.env.JEST_WORKER_ID) {
  dotenv.config();
}

import express, { Express, Request, Response, NextFunction } from 'express';
import { createMetricsMiddleware } from '../../src/contexts/shared/infrastructure/telemetry/metrics_middleware';
import { traceContextMiddleware } from './middlewares/trace_context.middleware';
import { cookiesMiddleware } from './middlewares/cookies.middleware';
import { createContainer, type AppDependencies } from './container';
import { registerHttpRoutes } from './rest/v1/routes';

export type { AppDependencies } from './container';

/**
 * Factoría de la aplicación Express (Driver Adapter HTTP).
 * Permite inyección de dependencias para tests y entornos productivos.
 */
export function createApp(deps?: AppDependencies): Express {
  const app = express();
  const container = createContainer(app, deps);

  app.set('trust proxy', true);
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(traceContextMiddleware);
  app.use(createMetricsMiddleware(container.infrastructure.metricsAdapter));
  app.use(cookiesMiddleware);

  registerHttpRoutes(app, container);

  app.use((_err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'Internal Server Error' });
  });

  return app;
}

export const app = createApp();

async function onServerListening(targetApp: Express): Promise<void> {
  if (targetApp.locals.secretWatcher) {
    try {
      await targetApp.locals.secretWatcher.start();
      console.log('SecretWatcherService initialized and watching for CSI secret changes');
    } catch (err) {
      console.error('Failed to start SecretWatcherService:', err);
    }
  }
  const hasDb = Boolean(process.env.DATABASE_URL && process.env.NODE_ENV !== 'test');
  console.log(hasDb ? `Connected to PostgreSQL: ${process.env.DATABASE_URL}` : 'Running in isolated in-memory storage mode');
}

async function shutdownServer(
  signal: string,
  targetApp: Express,
  httpServer: ReturnType<Express['listen']>
): Promise<void> {
  console.log(`Received ${signal}, initiating graceful shutdown...`);
  if (targetApp.locals.secretWatcher) targetApp.locals.secretWatcher.stop();
  if (targetApp.locals.poolManager) await targetApp.locals.poolManager.close();
  if (targetApp.locals.metricsAdapter) {
    try {
      await targetApp.locals.metricsAdapter.shutdown();
    } catch (err) {
      console.error('Error shutting down metricsAdapter:', err);
    }
  }
  httpServer.close(() => {
    console.log('HTTP server closed.');
    process.exit(0);
  });
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  const server = app.listen(port, () => {
    console.log(`Identity Service HTTP Server listening on port ${port}`);
    void onServerListening(app);
  });

  process.on('SIGTERM', () => void shutdownServer('SIGTERM', app, server));
  process.on('SIGINT', () => void shutdownServer('SIGINT', app, server));
}
