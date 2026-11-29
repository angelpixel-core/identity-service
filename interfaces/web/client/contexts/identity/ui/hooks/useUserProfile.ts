import { useState, useEffect, useCallback } from 'react';
import {
  DEFAULT_PROFILE_CACHE_TTL_MS,
  getCachedUserProfile,
  setCachedUserProfile,
} from '../../data/profile.cache';
import { UserProfile } from '../../domain/types';

export interface UseUserProfileResult {
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * Custom Hook useUserProfile:
 * Orquesta la recuperación de perfil con soporte de caché del lado del cliente.
 */
export function useUserProfile(
  fetchProfile: () => Promise<UserProfile>,
  cacheKey?: string,
  cacheTtlMs: number = DEFAULT_PROFILE_CACHE_TTL_MS
): UseUserProfileResult {
  const [profile, setProfile] = useState<UserProfile | null>(() =>
    getCachedUserProfile(cacheKey, cacheTtlMs)
  );

  const [loading, setLoading] = useState<boolean>(!profile);
  const [error, setError] = useState<string | null>(null);

  const executeFetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchProfile();
      setProfile(data);
      setCachedUserProfile(cacheKey, data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load profile';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [fetchProfile, cacheKey]);

  useEffect(() => {
    if (!profile) {
      void executeFetch();
    }
  }, [executeFetch, profile]);

  return {
    profile,
    loading,
    error,
    refetch: executeFetch,
  };
}
