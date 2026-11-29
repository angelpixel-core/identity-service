import {
  ExternalIdentityProviderPort,
  FederatedProviderId,
} from '@identity/domain/ports/federation/external_identity_provider_port';
import { FederationStateManager } from '@identity/infrastructure/federation/federation_state_manager';
import { SecurityAuditLoggerPort } from '@identity/application/ports/security/audit_logger_port';
import { TenantFederatedProviderResolver } from '@identity/application/slices/federation/services/tenant_federated_provider_resolver';
import { ProcessFederatedCallbackCommand } from './command';
import { ProcessFederatedCallbackResult } from './dto';

export class ProcessFederatedCallbackCommandHandler {
  private readonly providers: Map<FederatedProviderId, ExternalIdentityProviderPort>;
  private readonly stateManager: FederationStateManager;
  private readonly auditLogger?: SecurityAuditLoggerPort;
  private readonly providerResolver?: TenantFederatedProviderResolver;

  constructor(
    providers: ExternalIdentityProviderPort[],
    stateManager: FederationStateManager,
    auditLogger?: SecurityAuditLoggerPort,
    providerResolver?: TenantFederatedProviderResolver
  ) {
    this.providers = new Map(providers.map((p) => [p.providerId, p]));
    this.stateManager = stateManager;
    this.auditLogger = auditLogger;
    this.providerResolver = providerResolver;
  }

  private async verifyCallbackState(state: string) {
    try {
      return this.stateManager.verifyState(state);
    } catch (err: unknown) {
      const reasonMessage = err instanceof Error ? err.message : String(err);
      await this.auditLogger?.logEvent({
        eventType: 'federation_callback_failed',
        timestamp: new Date(),
        reason: `Anti-CSRF state verification failed: ${reasonMessage}`,
      });
      throw err;
    }
  }

  private async resolveProviderAdapter(
    command: ProcessFederatedCallbackCommand,
    statePayload: ReturnType<FederationStateManager['verifyState']>
  ) {
    const providerId = command.provider || statePayload.provider;
    if (command.provider && command.provider !== statePayload.provider) {
      await this.auditLogger?.logEvent({
        eventType: 'federation_callback_failed',
        timestamp: new Date(),
        reason: `Provider mismatch: expected ${statePayload.provider}, got ${command.provider}`,
      });
      throw new Error(`Provider mismatch between URL (${command.provider}) and state (${statePayload.provider})`);
    }

    const adapter = this.providerResolver
      ? await this.providerResolver.resolve(statePayload.tenantId, providerId)
      : this.providers.get(providerId);
    if (!adapter) {
      throw new Error(`Unsupported identity provider: "${providerId}"`);
    }
    return { providerId, adapter };
  }

  public async execute(
    command: ProcessFederatedCallbackCommand
  ): Promise<ProcessFederatedCallbackResult> {
    if (!command.code?.trim()) throw new Error('Authorization code is required');
    if (!command.state?.trim()) throw new Error('State parameter is required');

    const statePayload = await this.verifyCallbackState(command.state);
    const { providerId, adapter } = await this.resolveProviderAdapter(command, statePayload);

    try {
      const userProfile = await adapter.exchangeCodeAndVerifyToken({
        code: command.code,
        redirectUri: statePayload.redirectUri,
        nonce: statePayload.nonce,
      });

      await this.auditLogger?.logEvent({
        eventType: 'federation_callback_processed',
        timestamp: new Date(),
        clientId: statePayload.clientId,
        metadata: {
          provider: providerId,
          tenantId: statePayload.tenantId,
          email: userProfile.email,
          externalSubjectId: userProfile.externalSubjectId,
        },
      });

      return { userProfile, statePayload };
    } catch (err: unknown) {
      const reasonMessage = err instanceof Error ? err.message : String(err);
      await this.auditLogger?.logEvent({
        eventType: 'federation_callback_failed',
        timestamp: new Date(),
        reason: `External IdP token exchange failed: ${reasonMessage}`,
        metadata: { provider: providerId, tenantId: statePayload.tenantId },
      });
      throw err;
    }
  }
}
