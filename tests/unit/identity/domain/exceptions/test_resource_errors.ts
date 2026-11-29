import { DomainError, DomainValidationError } from '../../../../../src/contexts/identity/domain/exceptions/user/error';
import {
  ResourceNotFoundError,
  ResourceConflictError,
} from '../../../../../src/contexts/identity/domain/exceptions/resource/error';

describe('Domain Exceptions: Resource Errors (Clean Architecture & Typed Status Codes)', () => {
  describe('ResourceNotFoundError', () => {
    it('should properly instantiate with message, statusCode 404 and errorCode not_found', () => {
      const error = new ResourceNotFoundError('Client application "c1" was not found');

      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(DomainError);
      expect(error).toBeInstanceOf(DomainValidationError);
      expect(error).toBeInstanceOf(ResourceNotFoundError);

      expect(error.message).toBe('Client application "c1" was not found');
      expect(error.statusCode).toBe(404);
      expect(error.errorCode).toBe('not_found');
      expect(error.name).toBe('ResourceNotFoundError');
      expect(error.stack).toBeDefined();
    });
  });

  describe('ResourceConflictError', () => {
    it('should properly instantiate with message, statusCode 409 and errorCode conflict', () => {
      const error = new ResourceConflictError('Client application "c1" already exists');

      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(DomainError);
      expect(error).toBeInstanceOf(DomainValidationError);
      expect(error).toBeInstanceOf(ResourceConflictError);

      expect(error.message).toBe('Client application "c1" already exists');
      expect(error.statusCode).toBe(409);
      expect(error.errorCode).toBe('conflict');
      expect(error.name).toBe('ResourceConflictError');
      expect(error.stack).toBeDefined();
    });
  });
});
