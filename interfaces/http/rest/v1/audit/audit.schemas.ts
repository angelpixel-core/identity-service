import { z } from 'zod';

const optionalTrimmedString = z
  .unknown()
  .optional()
  .transform((value) =>
    typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
  );

export const ALLOWED_AUDIT_SEVERITIES = ['INFO', 'WARN', 'ERROR', 'ALERT', 'CRITICAL'] as const;
export const ALLOWED_AUDIT_FORMATS = ['json', 'ndjson'] as const;

export const AuditEventsQuerySchema = z.object({
  tenantId: optionalTrimmedString,
  severity: optionalTrimmedString.transform((value) => value?.toUpperCase()),
  eventType: optionalTrimmedString.transform((value) => value?.toUpperCase()),
  traceId: optionalTrimmedString,
  limit: z
    .unknown()
    .optional()
    .transform((value) => {
      const raw = typeof value === 'string' ? parseInt(value, 10) : 50;
      return Number.isFinite(raw) ? Math.min(200, Math.max(1, raw)) : 50;
    }),
  format: optionalTrimmedString.transform((value) => (value ?? 'json').toLowerCase()),
});

export type AuditEventsQueryInput = z.infer<typeof AuditEventsQuerySchema>;
