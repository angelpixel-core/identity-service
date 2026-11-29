# TypeScript SDK Tests

Suites de pruebas automatizadas del SDK:
- `auth.test.ts`: Pruebas de `TokenManager` (smart in-memory cache, preemptive auto-renewal, invalidación y cache bypass).
- `client.test.ts`: Pruebas de integración de `IdentityServiceClient` y sus recursos (`auth.register`, `users.getProfile`, `oauth2.validateOrigin`, `oauth2.getValidToken`).
- `errors.test.ts`: Pruebas de jerarquía de excepciones y serialización compatible RFC 6749.
- `clients.test.ts`, `bindings.test.ts`, `tenants.test.ts`, `passkeys.test.ts`, `kyc.test.ts`, `governance.test.ts`: Pruebas por recurso (método HTTP, ruta con encoding, cabeceras `Authorization` / `x-tenant-id`, body y errores de transporte).
- `mock_transport.ts`: Transporte mock compartido (`get`/`post`/`put`/`patch`/`delete`) y constantes de autenticación (no es una suite).

