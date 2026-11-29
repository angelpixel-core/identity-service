import { AuthContextParams, HttpTransport, RequestOptions } from '../types/common';
import {
  BeginPasskeyAuthenticationParams,
  BeginPasskeyRegistrationParams,
  ListPasskeysResponse,
  PasskeyAuthenticationResult,
  PasskeyCeremonyOptions,
  PasskeySummary,
  RevokePasskeyParams,
  RevokePasskeyResponse,
  VerifyPasskeyAuthenticationParams,
  VerifyPasskeyRegistrationParams,
} from '../types/passkeys';
import { authRequestOptions, requireMethod, seg, unwrap } from './request_helpers';

/** Passkeys / WebAuthn: registro, listado, revocación y login passwordless (US-35, US-36). */
export class PasskeysResource {
  constructor(private readonly transport: HttpTransport) {}

  public async beginRegistration(
    params: BeginPasskeyRegistrationParams,
    options?: RequestOptions
  ): Promise<PasskeyCeremonyOptions> {
    const { token, tenantId, ...fields } = params;
    return unwrap(
      this.transport.post<PasskeyCeremonyOptions>(
        '/api/v1/auth/passkeys/register/options',
        fields,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async verifyRegistration(
    params: VerifyPasskeyRegistrationParams,
    options?: RequestOptions
  ): Promise<PasskeySummary> {
    const { token, tenantId, ...fields } = params;
    return unwrap(
      this.transport.post<PasskeySummary>(
        '/api/v1/auth/passkeys/register/verify',
        fields,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async list(params: AuthContextParams, options?: RequestOptions): Promise<ListPasskeysResponse> {
    const get = requireMethod(this.transport, 'get');
    return unwrap(get<ListPasskeysResponse>('/api/v1/auth/passkeys', authRequestOptions(params, options)));
  }

  public async revoke(params: RevokePasskeyParams, options?: RequestOptions): Promise<RevokePasskeyResponse> {
    const del = requireMethod(this.transport, 'delete');
    const { token, tenantId, id } = params;
    return unwrap(
      del<RevokePasskeyResponse>(
        `/api/v1/auth/passkeys/${seg(id)}`,
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async beginAuthentication(
    params: BeginPasskeyAuthenticationParams,
    options?: RequestOptions
  ): Promise<PasskeyCeremonyOptions> {
    const { tenantId, ...fields } = params;
    return unwrap(
      this.transport.post<PasskeyCeremonyOptions>('/api/v1/auth/passkeys/login/options', fields, {
        headers: { 'x-tenant-id': tenantId, ...(options?.headers || {}) },
        timeoutMs: options?.timeoutMs,
      })
    );
  }

  public async verifyAuthentication(
    params: VerifyPasskeyAuthenticationParams,
    options?: RequestOptions
  ): Promise<PasskeyAuthenticationResult> {
    const { tenantId, ...fields } = params;
    return unwrap(
      this.transport.post<PasskeyAuthenticationResult>('/api/v1/auth/passkeys/login/verify', fields, {
        headers: { 'x-tenant-id': tenantId, ...(options?.headers || {}) },
        timeoutMs: options?.timeoutMs,
      })
    );
  }
}
