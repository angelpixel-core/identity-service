import { HttpTransport, RequestOptions } from '../types/common';
import {
  FederatedCallbackParams,
  FederatedCallbackResponse,
  FederatedLoginParams,
  FederatedLoginResponse,
} from '../types/federation';

export type {
  FederatedCallbackParams,
  FederatedCallbackResponse,
  FederatedLoginParams,
  FederatedLoginResponse,
};

export class FederationResource {
  constructor(private readonly transport: HttpTransport) {}

  /**
   * Retrieves authorization URL and cryptographic state/nonce for external provider login
   */
  public async getLoginUrl(
    provider: string,
    params: FederatedLoginParams,
    options?: RequestOptions
  ): Promise<FederatedLoginResponse> {
    if (!this.transport.get) {
      throw new Error('Current HTTP transport does not implement GET method');
    }

    const query = new URLSearchParams({
      tenant_id: params.tenantId,
      redirect_uri: params.redirectUri,
      format: 'json',
    });

    if (params.clientId) {
      query.set('client_id', params.clientId);
    }
    if (params.prompt) {
      query.set('prompt', params.prompt);
    }
    if (params.loginHint) {
      query.set('login_hint', params.loginHint);
    }

    const response = await this.transport.get<FederatedLoginResponse>(
      `/api/v1/auth/federation/${provider}/login?${query.toString()}`,
      options
    );
    return response.data;
  }

  /**
   * Processes the external IdP callback authorization code
   */
  public async processCallback(
    provider: string,
    params: FederatedCallbackParams,
    options?: RequestOptions
  ): Promise<FederatedCallbackResponse> {
    if (!this.transport.get) {
      throw new Error('Current HTTP transport does not implement GET method');
    }

    const query = new URLSearchParams({
      code: params.code,
      state: params.state,
    });

    const response = await this.transport.get<FederatedCallbackResponse>(
      `/api/v1/auth/federation/${provider}/callback?${query.toString()}`,
      options
    );
    return response.data;
  }
}
