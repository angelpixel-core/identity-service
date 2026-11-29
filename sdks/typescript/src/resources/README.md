# Resources

Módulos de recursos de API desacoplados que exponen operaciones de alto nivel sobre las rutas de AngelPixel Identity Service:
- `AuthResource`: Registro de usuarios multi-tenant (`POST /api/v1/auth/register`).
- `UsersResource`: Consulta de perfil de usuario (`GET /api/v1/auth/me`).
- `OAuth2Resource`: Validación de origen (`POST /api/v1/oauth2/clients/validate`) y tokens M2M (`POST /api/v1/oauth2/token`).
- `FederationResource`: Inicio y callback de autenticación federada OIDC (`GET /api/v1/auth/federation/:provider/*`).
- `ClientsResource`: Listado, registro, actualización y rotación de secreto de clientes OAuth2 (`/api/v1/clients*`).
- `BindingsResource`: Vínculos N:M cliente ↔ tenant (`/api/v1/clients/:clientId/bindings*`).
- `TenantsResource`: Política de tenant y proveedores federados por tenant (`/api/v1/tenants/:tenantId/{policy,federation/providers}`).
- `PasskeysResource`: Registro, listado, revocación y login passwordless WebAuthn (`/api/v1/auth/passkeys*`).
- `KycResource`: Inicio de sesión y estado KYC (`/api/v1/auth/kyc/{sessions,status}`).
- `GovernanceResource`: Estado de bóveda, rotación de claves/credenciales, postura de plataforma y eventos de auditoría (`/api/v1/{secrets,platform,audit}/*`, requiere operador Root).

`request_helpers.ts` agrupa utilidades internas (`requireMethod`, `authRequestOptions`, `seg`, `unwrap`) compartidas por los recursos nuevos. Los métodos `PATCH`, `PUT` y `DELETE` del transporte son opcionales y fallan con un error explícito si no están implementados.

