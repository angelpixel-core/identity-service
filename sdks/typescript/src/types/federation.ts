export interface FederatedLoginParams {
  tenantId: string;
  redirectUri: string;
  clientId?: string;
  prompt?: string;
  loginHint?: string;
}

export interface FederatedLoginResponse {
  url: string;
  state: string;
  nonce: string;
}

export interface FederatedCallbackParams {
  code: string;
  state: string;
}

export interface FederatedCallbackResponse {
  status: string;
  tokens?: {
    access_token: string;
    token_type: string;
    expires_in: number;
    refresh_token?: string;
  };
  user?: {
    id: string;
    email: string;
    tenantId: string;
  };
  isNewUser?: boolean;
  linked?: boolean;
  userProfile: {
    provider: string;
    externalSubjectId: string;
    email: string;
    emailVerified: boolean;
    name?: string;
    picture?: string;
    rawClaims?: Record<string, unknown>;
  };
  statePayload: {
    tenantId: string;
    clientId?: string;
    redirectUri: string;
    provider: string;
  };
}
