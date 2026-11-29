import type { AsymmetricKeyProviderPort } from '@identity/domain/ports/crypto/asymmetric_key_provider_port';
import type { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';

/**
 * Capacidad opcional: proveedor criptográfico con conteo de claves retenidas en ventana de gracia (US-16).
 */
export interface RetainedKeysCapable {
  getRetainedKeysCount(): number;
}

/**
 * Type Guard que verifica si un proveedor implementa RetainedKeysCapable sin recurrir a `any`.
 */
export function hasRetainedKeysCapability(provider: unknown): provider is RetainedKeysCapable {
  return (
    typeof provider === 'object' &&
    provider !== null &&
    'getRetainedKeysCount' in provider &&
    typeof (provider as RetainedKeysCapable).getRetainedKeysCount === 'function'
  );
}

/**
 * Resuelve el número de claves retenidas con fallback determinista.
 */
export function resolveRetainedKeysCount(
  provider: AsymmetricKeyProviderPort,
  fallback: number
): number {
  return hasRetainedKeysCapability(provider) ? provider.getRetainedKeysCount() : fallback;
}

/**
 * Capacidad opcional: logger de auditoría con buffer forense circular en memoria (US-19).
 */
export interface BufferCapacityCapable {
  getBufferCapacity(): number;
}

/**
 * Type Guard que verifica si un logger implementa BufferCapacityCapable sin recurrir a `any`.
 */
export function hasBufferCapacityCapability(logger: unknown): logger is BufferCapacityCapable {
  return (
    typeof logger === 'object' &&
    logger !== null &&
    'getBufferCapacity' in logger &&
    typeof (logger as BufferCapacityCapable).getBufferCapacity === 'function'
  );
}

/**
 * Resuelve la capacidad máxima del buffer de auditoría con fallback por defecto (500).
 */
export function resolveBufferCapacity(
  logger: SecurityAuditLoggerPort,
  fallback = 500
): number {
  return hasBufferCapacityCapability(logger) ? logger.getBufferCapacity() : fallback;
}
