import fs from 'fs';
import path from 'path';
import type { PeerCertificate } from 'tls';
import { PoolConfig } from 'pg';

export class SecurityConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecurityConfigurationError';
    Object.setPrototypeOf(this, SecurityConfigurationError.prototype);
  }
}

export interface PostgresSslOptions {
  readonly enabled?: boolean;
  readonly ca?: string | Buffer | Array<string | Buffer>;
  readonly caPath?: string;
  readonly rejectUnauthorized?: boolean;
  readonly minVersion?: 'TLSv1.2' | 'TLSv1.3';
  readonly checkServerIdentity?: (host: string, cert: PeerCertificate) => Error | undefined;
}

/**
 * Secondary Infrastructure Helper: PostgresSslConfigFactory
 * Construye configuraciones de conexión PostgreSQL (node-pg) criptográficamente blindadas,
 * forzando validación estricta de certificados CA y TLS 1.2+ conforme a PCI-DSS v4.0 (Req 4.1)
 * y SOC 2 Type II (CC6.7).
 *
 * Incluye un "Anti-Downgrade Security Guard" que bloquea cualquier intento de deshabilitar
 * la verificación de certificados (`rejectUnauthorized: false`).
 */
function assertNoRejectUnauthorizedDisabled(
  baseConfig: PoolConfig,
  options?: PostgresSslOptions
): void {
  const msg =
    'Disabling certificate validation (rejectUnauthorized: false) is strictly forbidden under PCI-DSS v4.0 Req 4.1 and SOC 2 CC6.7';
  if (options?.rejectUnauthorized === false) {
    throw new SecurityConfigurationError(msg);
  }
  if (baseConfig.ssl && typeof baseConfig.ssl === 'object' && baseConfig.ssl.rejectUnauthorized === false) {
    throw new SecurityConfigurationError(msg);
  }
}

function shouldEnableSsl(baseConfig: PoolConfig, options?: PostgresSslOptions): boolean {
  const opts = options ?? {};
  if (opts.enabled === false) return false;
  return [
    opts.enabled === true,
    opts.ca !== undefined,
    opts.caPath !== undefined,
    Boolean(process.env.DATABASE_SSL_CA),
    Boolean(process.env.DATABASE_SSL_CA_PATH),
    baseConfig.ssl !== undefined,
    process.env.DATABASE_SSL_MODE === 'verify-full',
    process.env.DATABASE_SSL_MODE === 'require',
  ].some(Boolean);
}

function resolveSslCaCertificate(
  options?: PostgresSslOptions
): string | Buffer | Array<string | Buffer> | undefined {
  if (options?.ca) return options.ca;
  const caPath = options?.caPath || process.env.DATABASE_SSL_CA_PATH;
  if (caPath && fs.existsSync(caPath)) {
    return fs.readFileSync(path.resolve(caPath), 'utf8');
  }
  return process.env.DATABASE_SSL_CA || undefined;
}

function buildStrictSslObject(
  baseSsl: PoolConfig['ssl'],
  options?: PostgresSslOptions
): Exclude<PoolConfig['ssl'], boolean | undefined> {
  const opts = options ?? {};
  const resolvedCa = resolveSslCaCertificate(opts);
  const existingSslObj = typeof baseSsl === 'object' && baseSsl !== null ? baseSsl : {};
  const existingMinVersion =
    'minVersion' in existingSslObj && typeof existingSslObj.minVersion === 'string'
      ? existingSslObj.minVersion
      : undefined;

  return {
    ...existingSslObj,
    rejectUnauthorized: true,
    minVersion: opts.minVersion ?? existingMinVersion ?? 'TLSv1.2',
    ...(resolvedCa ? { ca: resolvedCa } : {}),
    ...(opts.checkServerIdentity ? { checkServerIdentity: opts.checkServerIdentity } : {}),
  };
}

export function createSecurePostgresConfig(
  rawConfig: string | PoolConfig,
  options?: PostgresSslOptions
): PoolConfig {
  const baseConfig: PoolConfig =
    typeof rawConfig === 'string'
      ? parseConnectionStringToPoolConfig(rawConfig, options?.enabled === true)
      : { ...rawConfig };

  assertNoRejectUnauthorizedDisabled(baseConfig, options);

  if (!shouldEnableSsl(baseConfig, options)) {
    if (baseConfig.ssl === false || options?.enabled === false) {
      delete baseConfig.ssl;
    }
    return baseConfig;
  }

  baseConfig.ssl = buildStrictSslObject(baseConfig.ssl, options);
  return baseConfig;
}

function validateSslMode(sslMode: string | undefined, sslEnforced: boolean): boolean {
  if (sslMode === 'no-verify' || sslMode === 'allow' || sslMode === 'prefer') {
    throw new SecurityConfigurationError(
      `Insecure sslmode '${sslMode}' is forbidden. Encrypted transport must enforce full certificate verification.`
    );
  }
  if (sslMode === 'disable' && sslEnforced) {
    throw new SecurityConfigurationError(
      "Insecure sslmode 'disable' is forbidden when encrypted transport is enforced under PCI-DSS v4.0 Req 4.1 and SOC 2 CC6.7."
    );
  }
  return sslMode === 'require' || sslMode === 'verify-ca' || sslMode === 'verify-full';
}

/**
 * Parsea y normaliza una URL de conexión de PostgreSQL a PoolConfig,
 * detectando parámetros de consulta relacionados con SSL y aplicando salvaguardas.
 */
function parseConnectionStringToPoolConfig(
  connectionString: string,
  sslEnforced = false
): PoolConfig {
  try {
    const parsedUrl = new URL(connectionString);
    const sslMode = parsedUrl.searchParams.get('sslmode')?.toLowerCase();
    const requiresSsl = validateSslMode(sslMode, sslEnforced);
    const config: PoolConfig = { connectionString };
    if (requiresSsl) {
      config.ssl = { rejectUnauthorized: true };
    }
    return config;
  } catch (err: unknown) {
    if (err instanceof SecurityConfigurationError) throw err;
    return { connectionString };
  }
}
