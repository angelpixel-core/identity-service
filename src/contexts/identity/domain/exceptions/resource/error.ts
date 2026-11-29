import { DomainValidationError } from '../user/error';

/**
 * Excepción de Dominio: ResourceNotFoundError (HTTP 404)
 * Se dispara cuando una entidad solicitada no existe o no pertenece al inquilino activo.
 */
export class ResourceNotFoundError extends DomainValidationError {
  public readonly errorCode = 'not_found';
  public readonly statusCode = 404;

  constructor(message: string) {
    super(message);
  }
}

/**
 * Excepción de Dominio: ResourceConflictError (HTTP 409)
 * Se dispara cuando se viola una regla de unicidad o colisión de estado (p.ej. cliente duplicado, binding duplicado, dominio ya ocupado).
 */
export class ResourceConflictError extends DomainValidationError {
  public readonly errorCode = 'conflict';
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
  }
}
