# @angelpixel/identity-sdk (TypeScript)

SDK modular y tipado para Node.js y navegadores que facilita la interacción con el Identity Service de AngelPixel.

## Características

- **Modular:** Sub-recursos dedicados (`client.auth`, `client.users`, `client.oauth2`, `client.discovery`, `client.federation`, `client.clients`, `client.bindings`, `client.tenants`, `client.passkeys`, `client.kyc`, `client.governance`).
- **OAuth2 M2M Smart Caching:** Deduplicación automática de solicitudes y renovación proactiva antes de la expiración del token (buffer por defecto: 60s).
- **Dual Support:** Funciona de forma transparente tanto en entornos de Backend (Node.js con `fetch`) como Frontend (navegador).
- **Transporte desacoplado:** Admite inyección de adaptadores HTTP personalizados (`HttpTransport`) para pruebas o proxies corporativos.
- **Jerarquía de Errores Tipada:** Mapeo de errores RFC 6749 y HTTP a clases específicas (`AuthenticationError`, `OAuth2ProtocolError`, `ValidationError`, etc.).

## Instalación

```bash
npm install @angelpixel/identity-sdk
```

## Uso Rápido

### Autenticación M2M (Client Credentials Grant)

```typescript
import { IdentityServiceClient } from '@angelpixel/identity-sdk';

const client = new IdentityServiceClient({
  baseUrl: 'http://localhost:4000',
  refreshBufferSeconds: 60,
});

// Obtener token con Smart Cache en memoria
const token = await client.oauth2.getValidToken({
  clientId: 'm2m-service-app',
  clientSecret: 'MiSecretoSuperSeguro123!',
  scope: 'identity:read',
});

console.log('Access Token:', token.access_token);
```

### Registro de Usuario

```typescript
const registerResponse = await client.auth.register({
  tenantId: 'alpha-corp',
  email: 'admin@alpha.com',
  password: 'Password123!',
  name: 'Alpha Admin',
});
```

### Consulta de Perfil de Usuario

```typescript
const profile = await client.users.getProfile({
  token: token.access_token,
  tenantId: 'alpha-corp',
});

console.log('Perfil:', profile.email);
```


### Gestión de Clientes OAuth2 y Bindings

```typescript
const auth = { token: token.access_token, tenantId: 'alpha-corp' };

const created = await client.clients.register({
  ...auth,
  clientId: 'web-app',
  clientName: 'Web App',
  clientType: 'confidential',
  redirectUris: ['https://app.alpha.com/callback'],
});
console.log('Secreto (se muestra una sola vez):', created.clientSecret);

await client.clients.rotateSecret({ ...auth, clientId: 'web-app', gracePeriodSeconds: 300 });
await client.bindings.create({ ...auth, clientId: 'web-app', customDomain: 'login.alpha.com' });
```

### Política de Tenant, Passkeys y KYC

```typescript
await client.tenants.upsertPolicy({
  ...auth,
  targetTenantId: 'alpha-corp',
  allowedAuthMethods: { passkeys: true },
  kycPolicy: { required: true, minLevel: 'basic' },
});

const options = await client.passkeys.beginRegistration(auth);
const session = await client.kyc.startSession({ ...auth, level: 'basic' });
```

### Gobernanza (solo operadores Root)

```typescript
const posture = await client.governance.getPlatformPosture(auth);
const events = await client.governance.listAuditEvents({ ...auth, severity: 'ALERT', limit: 50 });
await client.governance.rotateSigningKey({ ...auth, gracePeriodMs: 60_000 });
```

> El transporte por defecto soporta `GET`, `POST`, `PUT`, `PATCH` y `DELETE`. Si inyectas un transporte propio, implementa los métodos que uses; los recursos fallan con un error explícito si falta alguno.
