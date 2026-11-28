import { z } from 'zod';

const RequiredAttributesSchema = z
  .object({
    phone: z.boolean().optional(),
  })
  .passthrough();

const KycPolicyInputSchema = z
  .object({
    required: z.boolean().optional(),
    minLevel: z.string().optional(),
  })
  .passthrough();

const AllowedAuthMethodsSchema = z
  .object({
    password: z.boolean().optional(),
    passkeys: z.boolean().optional(),
    federatedOidc: z.boolean().optional(),
  })
  .passthrough();

export const UpsertTenantPolicySchema = z.object({
  requiredAttributes: RequiredAttributesSchema.optional(),
  required_attributes: RequiredAttributesSchema.optional(),
  kycPolicy: KycPolicyInputSchema.optional(),
  kyc_policy: KycPolicyInputSchema.optional(),
  allowedAuthMethods: AllowedAuthMethodsSchema.optional(),
  allowed_auth_methods: AllowedAuthMethodsSchema.optional(),
});

export const UpsertTenantFederatedProviderSchema = z.object({
  providerKey: z.string().trim().min(1, 'providerKey, displayName, issuerUrl and clientId are required'),
  displayName: z.string().trim().min(1, 'providerKey, displayName, issuerUrl and clientId are required'),
  protocol: z.enum(['oidc', 'oauth2']).optional().default('oidc'),
  issuerUrl: z.string().trim().min(1, 'providerKey, displayName, issuerUrl and clientId are required'),
  clientId: z.string().trim().min(1, 'providerKey, displayName, issuerUrl and clientId are required'),
  clientSecret: z.string().optional(),
  authorizationEndpoint: z.string().nullable().optional(),
  tokenEndpoint: z.string().nullable().optional(),
  jwksUri: z.string().nullable().optional(),
  scopes: z.array(z.string()).optional(),
  enabled: z.boolean().optional(),
});
