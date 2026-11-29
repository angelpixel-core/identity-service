import type { AuthContextParams } from './common';

/** Estado de claves asimétricas y pool de PostgreSQL (sin secretos). */
export type SecretsStatus = Record<string, unknown>;

/** Postura agregada de plataforma (gobernanza, vault, auditoría, SRE). */
export type PlatformPosture = Record<string, unknown>;

export interface RotateSigningKeyParams extends AuthContextParams {
  keyId?: string;
  gracePeriodMs?: number;
}

export interface RotateDbCredentialsParams extends AuthContextParams {
  databaseUrl?: string;
}

export type RotationResult = Record<string, unknown>;

export type AuditSeverity = 'INFO' | 'WARN' | 'ERROR' | 'ALERT' | 'CRITICAL';

export interface ListAuditEventsParams extends AuthContextParams {
  severity?: AuditSeverity;
  /** Filtra por tenant del evento. */
  eventTenantId?: string;
  eventType?: string;
  traceId?: string;
  /** 1–200 (por defecto 50 en el servidor). */
  limit?: number;
}

export interface AuditEventsResponse {
  status: string;
  source: string;
  retentionPolicy: Record<string, unknown>;
  count: number;
  filters: Record<string, unknown>;
  events: Record<string, unknown>[];
  timestamp: string;
}
