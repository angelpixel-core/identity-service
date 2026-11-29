export interface ProcessKycWebhookCommand {
  readonly tenantId: string;
  readonly providerRef: string;
  readonly verdict: 'VERIFIED' | 'REJECTED';
  readonly expiresAt?: string | null;
  readonly rawBody: string;
  readonly signatureHeader?: string;
  readonly ip?: string;
}
