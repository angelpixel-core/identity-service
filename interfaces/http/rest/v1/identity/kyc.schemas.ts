import { z } from 'zod';

export const StartKycSessionSchema = z.object({
  level: z.string().trim().min(1).optional(),
});

export const ProcessKycWebhookSchema = z
  .object({
    tenantId: z.string().trim().optional(),
    tenant_id: z.string().trim().optional(),
    providerRef: z.string().optional(),
    provider_ref: z.string().optional(),
    verdict: z.string().optional(),
    status: z.string().optional(),
    expiresAt: z.string().nullable().optional(),
    expires_at: z.string().nullable().optional(),
  })
  .passthrough();
