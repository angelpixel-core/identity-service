import { UserProfile } from '../domain/types';

export interface CachedProfileEntry {
  readonly data: UserProfile;
  readonly timestamp: number;
}

export const DEFAULT_PROFILE_CACHE_TTL_MS = 300_000;

const clientProfileCache = new Map<string, CachedProfileEntry>();

/**
 * Obtiene un perfil cacheado en memoria si la entrada existe y su TTL no expiró.
 */
export function getCachedUserProfile(
  cacheKey?: string,
  cacheTtlMs: number = DEFAULT_PROFILE_CACHE_TTL_MS
): UserProfile | null {
  if (!cacheKey) return null;
  const cached = clientProfileCache.get(cacheKey);
  if (!cached) return null;
  if (Date.now() - cached.timestamp >= cacheTtlMs) {
    clientProfileCache.delete(cacheKey);
    return null;
  }
  return cached.data;
}

/**
 * Almacena en caché un perfil de usuario asociado a su clave.
 */
export function setCachedUserProfile(cacheKey: string | undefined, data: UserProfile): void {
  if (!cacheKey) return;
  clientProfileCache.set(cacheKey, { data, timestamp: Date.now() });
}

/**
 * Limpia la caché completa o una entrada específica.
 */
export function clearCachedUserProfile(cacheKey?: string): void {
  if (cacheKey) {
    clientProfileCache.delete(cacheKey);
    return;
  }
  clientProfileCache.clear();
}
