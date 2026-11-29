/**
 * Lee una variable de configuración requerida para la UI web.
 * Falla de forma explícita (fail-closed) si no está configurada ni se proveyó override.
 */
export function requireWebEnv(key: string, override?: string): string {
  const envRecord = typeof process !== 'undefined' ? process.env : undefined;
  const value = (override ?? envRecord?.[key])?.trim();
  if (!value) {
    throw new Error(`Missing required web configuration: ${key}`);
  }
  return value;
}
