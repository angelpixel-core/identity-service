import { HttpTransport, RequestOptions } from '../types/common';
import {
  GetKycStatusParams,
  KycStatus,
  StartKycSessionParams,
  StartKycSessionResponse,
} from '../types/kyc';
import { authRequestOptions, requireMethod, unwrap } from './request_helpers';

/** Verificación KYC del usuario autenticado (US-32, US-37). El webhook del proveedor queda fuera del SDK. */
export class KycResource {
  constructor(private readonly transport: HttpTransport) {}

  public async startSession(
    params: StartKycSessionParams,
    options?: RequestOptions
  ): Promise<StartKycSessionResponse> {
    const { token, tenantId, level } = params;
    return unwrap(
      this.transport.post<StartKycSessionResponse>(
        '/api/v1/auth/kyc/sessions',
        { level },
        authRequestOptions({ token, tenantId }, options)
      )
    );
  }

  public async getStatus(params: GetKycStatusParams, options?: RequestOptions): Promise<KycStatus> {
    const get = requireMethod(this.transport, 'get');
    return unwrap(get<KycStatus>('/api/v1/auth/kyc/status', authRequestOptions(params, options)));
  }
}
