import { FederatedProviderProtocol } from '../../../../../domain/entities/tenant_federated_provider/entity';

export interface RegisterTenantFederatedProviderCommand {
  readonly targetTenantId: string;
  readonly callerTenantId: string;
  readonly callerRoles?: readonly string[];
  readonly isRootOperator?: boolean;
  readonly actorId: string;
  readonly providerKey: string;
  readonly displayName: string;
  readonly protocol: FederatedProviderProtocol;
  readonly issuerUrl: string;
  readonly authorizationEndpoint?: string | null;
  readonly tokenEndpoint?: string | null;
  readonly jwksUri?: string | null;
  readonly clientId: string;
  readonly clientSecret?: string;
  readonly scopes?: readonly string[];
  readonly enabled?: boolean;
}
