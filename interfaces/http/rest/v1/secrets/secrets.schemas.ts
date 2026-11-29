import { z } from 'zod';

export const RotateSigningKeySchema = z.object({
  keyId: z.string().optional(),
  gracePeriodMs: z.number().optional(),
});

export const RotateDbCredentialsSchema = z.object({
  databaseUrl: z.string().optional(),
});

export type RotateSigningKeyPayload = z.infer<typeof RotateSigningKeySchema>;
export type RotateDbCredentialsPayload = z.infer<typeof RotateDbCredentialsSchema>;
