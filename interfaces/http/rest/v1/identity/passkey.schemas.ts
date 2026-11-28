import { z } from 'zod';

export const BeginPasskeyRegistrationSchema = z.object({
  email: z.string().trim().min(1).optional(),
  clientId: z.string().trim().min(1).optional(),
  client_id: z.string().trim().min(1).optional(),
});

export const VerifyPasskeyRegistrationSchema = z
  .object({
    response: z.unknown().optional(),
    credential: z.unknown().optional(),
    clientId: z.string().trim().min(1).optional(),
    client_id: z.string().trim().min(1).optional(),
  })
  .passthrough();

export const BeginPasskeyAuthenticationSchema = z.object({
  email: z.string().trim().min(1).optional(),
  clientId: z.string().trim().min(1).optional(),
  client_id: z.string().trim().min(1).optional(),
});

export const VerifyPasskeyAuthenticationSchema = z
  .object({
    response: z.unknown().optional(),
    credential: z.unknown().optional(),
    challenge: z.string().optional(),
    clientId: z.string().trim().min(1).optional(),
    client_id: z.string().trim().min(1).optional(),
  })
  .passthrough();
