import { TenantTransactionRunnerPort } from '@identity/application/ports/database/tenant_transaction_runner_port';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { TenantSessionContext } from '@identity/domain/value_objects/tenant_session_context/value';
import { DatabaseClient } from '../repositories/user/postgres_user_repository';
import { CorrelationContextStorage } from '@shared/infrastructure/tracing/correlation_context_storage';
import { MetricsPort } from '@shared/domain/telemetry/metrics_port';

/**
 * Contrato de cliente de conexión obtenido del pool que incluye método de liberación.
 * En pg, pasar un valor truthy a release(err) descarta y destruye la conexión física del pool.
 */
export interface PoolClientWithRelease extends DatabaseClient {
  release(err?: boolean | Error): void;
}

/**
 * Contrato genérico para Connection Pools relacionales (e.g., pg.Pool).
 */
export interface ConnectionPool {
  connect(): Promise<PoolClientWithRelease>;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

/**
 * Contrato genérico de logging para observabilidad de infraestructura.
 */
export interface TransactionLogger {
  error(message: string, ...meta: unknown[]): void;
  warn?(message: string, ...meta: unknown[]): void;
  info?(message: string, ...meta: unknown[]): void;
}

/**
 * Secondary Adapter: TenantAwareTransactionRunner
 * Implementa TenantTransactionRunnerPort gestionando transacciones acotadas a un tenant.
 *
 * Propiedades Arquitectónicas:
 * 1. Usa `SET LOCAL app.current_tenant_id = $1` (vía `set_config($1, $2, true)`).
 * 2. El parámetro transaccional expira de forma nativa en PostgreSQL al terminar la transacción (`COMMIT`/`ROLLBACK`).
 * 3. Garantiza que la conexión física regresa al pool totalmente higienizada sin estado residual.
 * 4. Aplica Fail-Closed: las consultas sin este contexto devuelven 0 filas en tablas con RLS.
 * 5. Prevención de intoxicación de pool: si ocurre un fallo en rollback o transacción, `release(true)` descarta la conexión.
 * 6. Observabilidad y encadenamiento: los fallos en rollback se registran en el logger y se anexan a la excepción raíz.
 * 7. Soporte para Savepoints y Anidamiento: soporta llamadas anidadas verificando la invariante anti-cross-tenant con `TenantSessionContext`.
 */
export class TenantAwareTransactionRunner implements TenantTransactionRunnerPort {
  private static readonly activeSessions = new WeakMap<DatabaseClient, TenantSessionContext>();

  constructor(
    private readonly pool: ConnectionPool,
    private readonly logger: TransactionLogger = console,
    private readonly boundClient?: DatabaseClient,
    private readonly boundSession?: TenantSessionContext,
    private readonly metricsPort?: MetricsPort
  ) {}

  /**
   * Crea una instancia del runner vinculada a un cliente transaccional y contexto de sesión específicos.
   */
  public withClient(client: DatabaseClient, session: TenantSessionContext): TenantAwareTransactionRunner {
    return new TenantAwareTransactionRunner(this.pool, this.logger, client, session, this.metricsPort);
  }

  /**
   * Ejecuta una función dentro de un bloque transaccional asociado al contexto del tenant.
   * Si se especifica un existingClient (o el runner fue creado con withClient), utiliza Savepoints.
   *
   * @param tenant Identificador del tenant (TenantSessionContext, TenantId o string no vacío).
   * @param operation Callback que recibe el cliente transaccional y el contexto de sesión activo.
   * @param existingClient Conexión opcional para anidamiento transaccional.
   * @returns Resultado del callback.
   */
  private async applySessionVariables(
    client: DatabaseClient,
    targetSession: TenantSessionContext
  ): Promise<void> {
    await client.query("SELECT set_config('app.current_tenant_id', $1, true)", [
      targetSession.getTenantIdValue(),
      true,
    ]);
    TenantAwareTransactionRunner.activeSessions.set(client, targetSession);

    const activeTrace = CorrelationContextStorage.current();
    if (activeTrace) {
      await client.query("SELECT set_config('app.traceparent', $1, true)", [
        activeTrace.toTraceparent(),
        true,
      ]);
      await client.query("SELECT set_config('app.request_id', $1, true)", [
        activeTrace.requestId,
        true,
      ]);
    }
  }

  public async runInTenantContext<T>(
    tenant: TenantSessionContext | TenantId | string,
    operation: (client: DatabaseClient, session: TenantSessionContext) => Promise<T>,
    existingClient?: DatabaseClient
  ): Promise<T> {
    const targetSession = this.resolveSessionContext(tenant);
    const clientToUse = existingClient || this.boundClient;

    // Si ya existe una conexión transaccional activa, operamos bajo Savepoint
    if (clientToUse) {
      return this.executeInNestedSavepoint(clientToUse, targetSession, operation);
    }

    // Flujo raíz: adquisición de conexión desde el pool y apertura de transacción BEGIN
    const startTime = process.hrtime.bigint();
    const client = await this.pool.connect();
    let hasError = false;

    try {
      try {
        await client.query('BEGIN');
      } catch (err) {
        hasError = true;
        throw err;
      }

      try {
        await this.applySessionVariables(client, targetSession);
      } catch (err) {
        hasError = true;
        await this.handleRollback(client, err, 'set_config');
        throw err;
      }

      let result: T;
      try {
        result = await operation(client, targetSession);
      } catch (err) {
        hasError = true;
        await this.handleRollback(client, err, 'operation');
        throw err;
      }

      try {
        await client.query('COMMIT');
      } catch (err) {
        hasError = true;
        await this.handleRollback(client, err, 'commit');
        throw err;
      }

      return result;
    } catch (rootError) {
      hasError = true;
      throw rootError;
    } finally {
      if (this.metricsPort) {
        const diffNs = process.hrtime.bigint() - startTime;
        const durationSeconds = Number(diffNs) / 1_000_000_000;
        this.metricsPort.recordDatabaseQuery(durationSeconds, {
          operation: 'transaction',
          table: 'all',
          tenantId: targetSession.getTenantIdValue(),
        });
      }
      TenantAwareTransactionRunner.activeSessions.delete(client);
      if (typeof client.release === 'function') {
        client.release(hasError);
      }
    }
  }

  /**
   * Ejecuta la operación bajo un Savepoint garantizando que no exista violación cross-tenant.
   */
  private async executeInNestedSavepoint<T>(
    client: DatabaseClient,
    targetSession: TenantSessionContext,
    operation: (client: DatabaseClient, session: TenantSessionContext) => Promise<T>
  ): Promise<T> {
    const startTime = process.hrtime.bigint();
    const activeSession = this.boundSession || TenantAwareTransactionRunner.activeSessions.get(client);

    // Invariante de seguridad: si hay una sesión activa en la conexión, debe coincidir estrictamente
    if (activeSession) {
      activeSession.assertMatchingTenant(targetSession.getTenantId());
    }

    const savepointName = `sp_${Math.random().toString(36).substring(2, 9)}`;

    await client.query(`SAVEPOINT ${savepointName}`);

    try {
      const result = await operation(client, targetSession);
      await client.query(`RELEASE SAVEPOINT ${savepointName}`);
      return result;
    } catch (err) {
      try {
        await client.query(`ROLLBACK TO SAVEPOINT ${savepointName}`);
      } catch (rollbackErr) {
        this.logger.error(
          `[TenantAwareTransactionRunner] Failure executing ROLLBACK TO SAVEPOINT '${savepointName}'.`,
          { err, rollbackErr }
        );
      }
      throw err;
    } finally {
      if (this.metricsPort) {
        const diffNs = process.hrtime.bigint() - startTime;
        const durationSeconds = Number(diffNs) / 1_000_000_000;
        this.metricsPort.recordDatabaseQuery(durationSeconds, {
          operation: 'savepoint',
          table: 'all',
          tenantId: targetSession.getTenantIdValue(),
        });
      }
    }
  }

  /**
   * Normaliza y valida el identificador o contexto del tenant devolviendo un TenantSessionContext.
   */
  private resolveSessionContext(tenant: TenantSessionContext | TenantId | string): TenantSessionContext {
    if (!tenant) {
      throw new Error('tenantId cannot be empty');
    }

    if (tenant instanceof TenantSessionContext) {
      return tenant;
    }

    const raw = typeof tenant === 'string' ? tenant : tenant.getValue();
    const trimmed = raw.trim();

    if (trimmed.length === 0) {
      throw new Error('tenantId cannot be empty');
    }

    return TenantSessionContext.create(trimmed);
  }

  /**
   * Ejecuta ROLLBACK registrando fallos en observabilidad y encadenando el error a la excepción primaria.
   */
  private async handleRollback(
    client: DatabaseClient,
    primaryError: unknown,
    stage: 'set_config' | 'operation' | 'commit'
  ): Promise<void> {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      this.logger.error(
        `[TenantAwareTransactionRunner] Critical failure executing ROLLBACK during stage '${stage}'. Discarding connection from pool.`,
        { primaryError, rollbackError }
      );

      if (primaryError instanceof Error && rollbackError instanceof Error) {
        interface ErrorWithRollback extends Error {
          rollbackError?: Error;
        }
        (primaryError as ErrorWithRollback).rollbackError = rollbackError;
      }
    }
  }
}
