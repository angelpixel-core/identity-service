/**
 * Jerarquía de excepciones tipadas del SDK de AngelPixel Identity Service.
 * Cumple con RFC 6749 para errores OAuth2 y errores HTTP estándar.
 */
export class IdentitySDKError extends Error {
  public readonly status: number;
  public readonly error: string;
  public readonly error_description?: string;

  constructor(status: number, error: string, errorDescription?: string) {
    super(errorDescription ? `${error}: ${errorDescription}` : error);
    this.name = 'IdentitySDKError';
    this.status = status;
    this.error = error;
    this.error_description = errorDescription;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class AuthenticationError extends IdentitySDKError {
  constructor(error: string = 'invalid_client', errorDescription?: string) {
    super(401, error, errorDescription);
    this.name = 'AuthenticationError';
  }
}

export class AuthorizationError extends IdentitySDKError {
  constructor(error: string = 'forbidden', errorDescription?: string) {
    super(403, error, errorDescription);
    this.name = 'AuthorizationError';
  }
}

export class ValidationError extends IdentitySDKError {
  constructor(error: string = 'invalid_request', errorDescription?: string) {
    super(400, error, errorDescription);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends IdentitySDKError {
  constructor(error: string = 'not_found', errorDescription?: string) {
    super(404, error, errorDescription);
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends IdentitySDKError {
  constructor(error: string = 'conflict', errorDescription?: string) {
    super(409, error, errorDescription);
    this.name = 'ConflictError';
  }
}

export class OAuth2ProtocolError extends IdentitySDKError {
  constructor(status: number, error: string, errorDescription?: string) {
    super(status, error, errorDescription);
    this.name = 'OAuth2ProtocolError';
  }
}

type HttpErrorPayload = {
  error?: string;
  error_description?: string;
  message?: string;
};

const HTTP_ERROR_FACTORIES: Record<number, (error: string, desc?: string) => IdentitySDKError> = {
  400: (error, desc) => new ValidationError(error, desc),
  401: (error, desc) => new AuthenticationError(error, desc),
  403: (error, desc) => new AuthorizationError(error, desc),
  404: (error, desc) => new NotFoundError(error, desc),
  409: (error, desc) => new ConflictError(error, desc),
};

export function parseHttpError(status: number, data: unknown): IdentitySDKError {
  const payload = (typeof data === 'object' && data !== null ? data : {}) as HttpErrorPayload;
  const fallbackError = status === 401 ? 'unauthorized' : 'request_failed';
  const error = payload.error || fallbackError;
  const errorDescription = payload.error_description || payload.message || undefined;
  const factory = HTTP_ERROR_FACTORIES[status];
  return factory ? factory(error, errorDescription) : new IdentitySDKError(status, error, errorDescription);
}

