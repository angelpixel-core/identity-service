# Reglas de Convención de Imports & Path Aliases

Esta regla establece el estándar obligatorio de importación para el proyecto `identity-service`, aplicable tanto a desarrolladores como a agentes autónomos de IA.

---

## 1. Jerarquía Canónica de Capas (Outside-In)

Todo archivo de TypeScript (`.ts`, `.tsx`) debe organizar sus imports en un máximo de **5 grupos secuenciales**, delimitados por una línea en blanco y encabezados opcionalmente por un comentario descriptor:

| Nivel | Capa Arquitectónica | Descripción / Prefijo de Path |
| :---: | :--- | :--- |
| **1** | **Dependencias Externas** | Módulos nativos de Node.js (`crypto`, `fs`, `path`) y librerías de npm (`express`, `supertest`, `zod`, `bcrypt`). |
| **2** | **Interfaces** | Adaptadores primarios / de entrada (`@interfaces/http/*`, `@interfaces/web/*`, CLI). |
| **3** | **Infraestructura** | Adaptadores secundarios técnicos (`@identity/infrastructure/*`, `@shared/infrastructure/*`). |
| **4** | **Aplicación** | Puertos, comandos, queries y handlers (`@identity/application/*`). |
| **5** | **Dominio** | Agregados, entidades, value objects, eventos y excepciones (`@identity/domain/*`). |

---

## 2. Path Aliases Oficiales (Definidos en `tsconfig.json` y `jest.config.js`)

Queda terminantemente desaconsejado el uso de rutas relativas profundas con tres o más niveles de retroceso (`../../../`). Se deben usar los alias configurados:

- `@interfaces/*` $\to$ `interfaces/*`
- `@identity/domain/*` $\to$ `src/contexts/identity/domain/*`
- `@identity/application/*` $\to$ `src/contexts/identity/application/*`
- `@identity/infrastructure/*` $\to$ `src/contexts/identity/infrastructure/*`
- `@shared/*` $\to$ `src/contexts/shared/*`

---

## 3. Uso Obligatorio de `import type`

Cuando un import se utilice únicamente como tipo o interfaz en TypeScript y no genere código JavaScript en runtime, debe declararse explícitamente:

```typescript
// Correcto
import type { Request, Response } from 'express';
import type { UserRepositoryPort } from '@identity/application/ports/user/repository';

// Incorrecto
import { Request, Response } from 'express';
```

---

## 4. Ejemplo Canónico de Referencia

Archivo de referencia: `tests/integration/security/test_cross_tenant_penetration.ts`

```typescript
// 1. Librerías Externas (3rd-Party & Runtime)
import type { Express } from 'express';
import request from 'supertest';

// 2. Capa de Interfaces (Adaptadores Primarios / Servidor HTTP)
import { createApp } from '@interfaces/http/server';

// 3. Capa de Infraestructura (Adaptadores Secundarios / Logging)
import { InMemorySecurityAuditLogger } from '@identity/infrastructure/logging/memory_security_audit_logger';

// 4. Capa de Aplicación (Puertos e Interfaces)
import type { UserRepositoryPort } from '@identity/application/ports/user/repository';

// 5. Capa de Dominio (Agregados, Value Objects y Excepciones Puras)
import { User } from '@identity/domain/entities/user/aggregate';
import { CrossTenantContextViolationError } from '@identity/domain/exceptions/security/error';
import { Email } from '@identity/domain/value_objects/email/value';
import { TenantId } from '@identity/domain/value_objects/tenant_id/value';
import { TenantSessionContext } from '@identity/domain/value_objects/tenant_session_context/value';
```
