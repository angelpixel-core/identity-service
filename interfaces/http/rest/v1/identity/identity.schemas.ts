import { z } from 'zod';

/**
 * Esquema de validación para el payload de registro de usuario en la API REST.
 * Aplica reglas estrictas de formato para email y longitud mínima de contraseña.
 */
export const RegisterUserSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  tenantId: z.string().optional(),
  roles: z.array(z.string()).optional(),
  phone: z.string().optional().nullable(),
});

export type RegisterUserPayload = z.infer<typeof RegisterUserSchema>;

export const LoginUserSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
  tenantId: z.string().optional(),
});

export type LoginUserPayload = z.infer<typeof LoginUserSchema>;

// --- KYC Verification Schemas ---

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

// --- WebAuthn Passkeys Schemas ---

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
