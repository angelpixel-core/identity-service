import {
  hasRetainedKeysCapability,
  resolveRetainedKeysCount,
  hasBufferCapacityCapability,
  resolveBufferCapacity,
} from '../../../../../src/contexts/identity/application/slices/governance_security/services/capabilities';
import type { AsymmetricKeyProviderPort } from '../../../../../src/contexts/identity/domain/ports/crypto/asymmetric_key_provider_port';
import type { SecurityAuditLoggerPort } from '../../../../../src/contexts/identity/application/ports/security/audit_logger_port';

describe('Governance & Security: Capabilities Service (Type Guards & Safe Fallbacks)', () => {
  describe('hasRetainedKeysCapability & resolveRetainedKeysCount', () => {
    it('should return true and resolve count when provider implements getRetainedKeysCount', () => {
      const capableProvider: AsymmetricKeyProviderPort & { getRetainedKeysCount(): number } = {
        getActiveKeyId: () => 'key-1',
        getPublicKeyJwks: () => ({ keys: [] }),
        getPublicKeyPem: () => 'pem',
        signToken: async () => 'jwt',
        verifyToken: async <T>(_token: string): Promise<T> => ({} as T),
        getRetainedKeysCount: () => 3,
      };

      expect(hasRetainedKeysCapability(capableProvider)).toBe(true);
      expect(resolveRetainedKeysCount(capableProvider, 0)).toBe(3);
    });

    it('should return false and resolve fallback when provider lacks getRetainedKeysCount', () => {
      const basicProvider: AsymmetricKeyProviderPort = {
        getActiveKeyId: () => 'key-1',
        getPublicKeyJwks: () => ({ keys: [] }),
        getPublicKeyPem: () => 'pem',
        signToken: async () => 'jwt',
        verifyToken: async <T>(_token: string): Promise<T> => ({} as T),
      };

      expect(hasRetainedKeysCapability(basicProvider)).toBe(false);
      expect(resolveRetainedKeysCount(basicProvider, 2)).toBe(2);
    });

    it('should safely return false for null, undefined or non-object values', () => {
      expect(hasRetainedKeysCapability(null)).toBe(false);
      expect(hasRetainedKeysCapability(undefined)).toBe(false);
      expect(hasRetainedKeysCapability('string')).toBe(false);
      expect(hasRetainedKeysCapability({ getRetainedKeysCount: 'not a function' })).toBe(false);
    });
  });

  describe('hasBufferCapacityCapability & resolveBufferCapacity', () => {
    it('should return true and resolve capacity when logger implements getBufferCapacity', () => {
      const capableLogger: SecurityAuditLoggerPort & { getBufferCapacity(): number } = {
        logEvent: async () => {},
        getBufferCapacity: () => 1000,
      };

      expect(hasBufferCapacityCapability(capableLogger)).toBe(true);
      expect(resolveBufferCapacity(capableLogger, 500)).toBe(1000);
    });

    it('should return false and resolve default 500 fallback when logger lacks getBufferCapacity', () => {
      const basicLogger: SecurityAuditLoggerPort = {
        logEvent: async () => {},
      };

      expect(hasBufferCapacityCapability(basicLogger)).toBe(false);
      expect(resolveBufferCapacity(basicLogger)).toBe(500);
      expect(resolveBufferCapacity(basicLogger, 250)).toBe(250);
    });

    it('should safely return false for null, undefined or non-object values', () => {
      expect(hasBufferCapacityCapability(null)).toBe(false);
      expect(hasBufferCapacityCapability(undefined)).toBe(false);
      expect(hasBufferCapacityCapability(123)).toBe(false);
      expect(hasBufferCapacityCapability({ getBufferCapacity: true })).toBe(false);
    });
  });
});
