import { HttpTransport } from '../src/types/common';

/** Transporte mock completo (get/post/put/patch/delete) con respuestas configurables. */
export function createMockTransport(data: unknown = {}, status = 200) {
  const res = (..._args: any[]) => Promise.resolve({ status, data });
  const transport = {
    get: jest.fn(res),
    post: jest.fn(res),
    put: jest.fn(res),
    patch: jest.fn(res),
    delete: jest.fn(res),
  };
  return transport as typeof transport & HttpTransport;
}

export const AUTH = { token: 'jwt-token', tenantId: 'acme-corp' };

export const AUTH_HEADERS = {
  Authorization: 'Bearer jwt-token',
  'x-tenant-id': 'acme-corp',
};
