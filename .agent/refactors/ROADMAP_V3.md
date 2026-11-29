---
id: REFACTOR-03
title: "Auditoría de Simetrías, Nomenclatura, Cohesión Estructural y Refinamiento Atómico"
status: completed
created_at: "2026-11-28T23:50:00-03:00"
updated_at: "2026-11-29T14:40:00-03:00"
source_tree: "../TREE.txt"
previous_roadmap: "./ROADMAP_V2.md"
bounded_contexts:
  - identity
  - shared
stages:
  - "Etapa 2 (Auditoría — Solo Lectura): Mapa de Simetrías, Nomenclatura y Cambios Recientes"
  - "Sub-etapa 2.0: Higiene (.DS_Store), Aliases (@shared/*) y Sincronización Documental"
  - "Sub-etapa 2.1: Capa HTTP (DI Container *.wiring.ts, Guards desacoplados, Zod Schemas y Tenants)"
  - "Sub-etapa 2.2: Frontend (Sufijo *.api.ts, Views en subcarpetas y Cobertura Storybook)"
  - "Sub-etapa 2.3: Núcleo identity (Postgres Repository, Domain Services y Value Objects)"
  - "Sub-etapa 2.4: Pirámide de Pruebas (unit/integration por slice y sufijo *.test.ts uniforme)"
  - "Sub-etapa 2.5: Endurecimiento ESLint (no-explicit-any) y Adopción Masiva de @aliases (ADR-0008)"
  - "Etapa 3: Pase Micro / Atómico (tipado estricto : any residuales, funciones y casos borde por slice)"
---

# 🏛️ Roadmap de Refactor Estructural y Nomenclatura v3 (`identity-service`)

Documento maestro consolidado al cierre de la **Auditoría de Simetrías, Nomenclatura y Cambios Recientes (Solo Lectura)** sobre la base de [`.agent/TREE.txt`](../TREE.txt) (386 directorios, 919 archivos) y las decisiones arquitectónicas consensuadas mediante **`/grill-me`**.

> *Nota de origen:* Consolida el diagnóstico técnico previo junto con los criterios de diseño acordados para cada eje antes de iniciar la ejecución por planes.

---

## ✅ Decisiones Arquitectónicas Consensuadas (`/grill-me`)

1. **Frontend (`interfaces/web/client/`) — Eje 1:**
   - Adoptar patrón con punto **`*.api.ts`** en `contexts/*/data/` manteniendo `snake_case` para módulos TypeScript no-React (`identity.api.ts`, `kyc.api.ts`, `passkeys.api.ts`, `client_validation.api.ts`, `auth_portal.api.ts`, `platform.api.ts`, `tenant.api.ts`) y preservando `camelCase` para React hooks (`useUserProfile.ts`).
   - Agrupar cada vista de `ui/views/` en su propia carpeta `ui/views/<Name>View/{<Name>View.tsx, <Name>View.stories.tsx, index.ts}` para simetría física 1:1 con `ui/components/<Component>/`.
   - Completar `.stories.tsx` en los 3 componentes faltantes de `identity/ui/components/` (`LoginForm`, `PasskeysPanel`, `KycVerificationPanel`) y añadir stories selectivas en los paneles interactivos más densos de `auth/`, `platform/` y `tenant/` (`PkceAndSessionsPanel`, `VaultAndRotationPanel`, `M2mPlaygroundPanel`, `RlsAndCrossTenantLabPanel`), evitando stories de relleno.

2. **Capa HTTP (`interfaces/http/`) — Eje 2:**
   - Eliminar la colisión archivo + carpeta (`container.ts` + `container/`) moviendo el Composition Root a `container/build_container.ts` + barrel `container/index.ts`, y estandarizar los submódulos internos bajo `*.wiring.ts` + `types.ts`.
   - Mover `middlewares/client_authorization.middleware.ts` a `guards/client_authorization.guard.ts` con fábrica `createClientAuthorizationGuard` (alias compatible temporal si aplica), y extraer los helpers compartidos de `oauth2/client.controller.ts` para romper la dependencia inversa `guard -> controller`.
   - Extraer `extract*Trace` compartido entre guards eliminando `(req as any).id`.
   - En `rest/v1/`: consolidar regla **1 `<modulo>.schemas.ts` con Zod por módulo con entrada** (absorbiendo `kyc.schemas.ts` y `passkey.schemas.ts` dentro de `identity.schemas.ts`, y añadiendo `audit.schemas.ts` y `secrets.schemas.ts`), y eliminar prefijos redundantes en `tenants/` (`policy.controller.ts`, `federation.controller.ts`).

3. **Núcleo (`src/contexts/`) y Pruebas (`tests/`) — Eje 3:**
   - Corregir inmediatamente el mapping roto `@shared/*` -> `src/contexts/shared/*` en `tsconfig.json`, `jest.config.js` y `.agent/rules/IMPORT_CONVENTIONS.md`.
   - Sanear asimetrías puntuales de `identity/`: `repositories/user/repository.ts` -> `postgres_user_repository.ts`, `domain/security/audit_sanitizer.ts` -> `domain/services/audit_sanitizer.ts`, y `domain/value_objects/crypto/{json_web_key,key_id}.ts` -> `value_objects/{json_web_key,key_id}/value.ts`.
   - Realizar una **reorganización integral de `tests/`** (habilitando renombres masivos y actualización de `jest.config.js` / globs): alinear `tests/unit/identity/application/` 1:1 con los 9 slices, mover los 4 sueltos de `unit/infrastructure/` a subcarpetas (`security/`, `cache/`, `logging/`), reorganizar `tests/integration/identity/` por slice/capa, y estandarizar sufijos a `*.test.ts` y `*_steps.test.ts`.
   - Aislar la adopción masiva de `@aliases` (`../../../../` -> `@identity/*`, `@shared/*`, `@interfaces/*`) en una sub-etapa dedicada posterior para no ensuciar los diffs de movimientos físicos.

4. **Higiene y Tooling — Eje 4:**
   - Activar `@typescript-eslint/no-explicit-any: 'error'` en `eslint.config.mjs` para `src/`, `sdks/typescript/src/` e `interfaces/` una vez estabilizada la estructura (y elevar `max-lines`/`complexity` a `'error'` en `sdks/` si aplica, manteniendo `'warn'` donde haya archivos grandes por partir).
   - Eliminar los 9 `.DS_Store` dentro de `.agent/` y consolidar `.agent/TREE.txt` como la única referencia canónica del árbol físico.

---

## 1. Mapa de Simetrías y Asimetrías

### A. Frontend (`interfaces/web/client/`)

- **Simétrico:**
  - `design-system/components/M3Primitives/` y todos los paneles bajo `contexts/*/ui/components/<ComponentName>/` ya siguen la anatomía `<Component>/<Component>.tsx` + `index.ts`.
  - Toda la capa de datos delega correctamente en [api_client.ts](../../interfaces/web/client/shared/api_client.ts).
- **Asimétrico / Hace ruido:**
  - **Capa `data/`:** [auth_portal_api.ts](../../interfaces/web/client/contexts/auth/data/auth_portal_api.ts), [platform_api.ts](../../interfaces/web/client/contexts/platform/data/platform_api.ts) y [tenant_api.ts](../../interfaces/web/client/contexts/tenant/data/tenant_api.ts) son módulos monolíticos `<context>_api.ts`, mientras `identity/data/` usa [api.ts](../../interfaces/web/client/contexts/identity/data/api.ts) genérico + 4 archivos granulares (`client_validation_api.ts`, `kyc_api.ts`, `passkeys_api.ts`, `profile_cache.ts`). Ninguno adopta aún el patrón con punto `*.api.ts`.
  - **Vistas (`ui/views/`) vs Componentes (`ui/components/`):** `auth`, `platform` y `tenant` tienen `ui/views/*View.tsx` + `*.stories.tsx` sueltos sin carpeta propia ni `index.ts` ([AuthPortalView.tsx](../../interfaces/web/client/contexts/auth/ui/views/AuthPortalView.tsx), [PlatformConsoleView.tsx](../../interfaces/web/client/contexts/platform/ui/views/PlatformConsoleView.tsx), [TenantConsoleView.tsx](../../interfaces/web/client/contexts/tenant/ui/views/TenantConsoleView.tsx)).
  - **Cobertura Storybook:** `identity/ui/components/` tiene 3/6 `.stories.tsx` (faltan `LoginForm`, `PasskeysPanel`, `KycVerificationPanel`), mientras `auth`, `platform` y `tenant` concentran la historia solo en la View y omiten stories para paneles interactivos complejos (`PkceAndSessionsPanel`, `VaultAndRotationPanel`, `M2mPlaygroundPanel`, `RlsAndCrossTenantLabPanel`).
  - **Hooks:** Solo `identity/ui/hooks/` existe ([useUserProfile.ts](../../interfaces/web/client/contexts/identity/ui/hooks/useUserProfile.ts)).
  - **Deuda de tipado:** `passkeys_api.ts` (L35), `ClientAuthorizationGuard.tsx` (L40) y `UserProfileCard.tsx` (L53) conservan `: any`.

### B. Capa HTTP, DI Container y Rutas (`interfaces/http/`)

- **Simétrico:**
  - `server.ts` (< 100 líneas) delega composición en `container` y montaje de rutas en `rest/v1/routes.ts`.
  - Cada recurso bajo `rest/v1/` expone su propio `routes.ts`.
- **Asimétrico / Hace ruido:**
  - **Colisión `container.ts` + `container/`:** [container.ts](../../interfaces/http/container.ts) convive en la raíz con el subdirectorio `interfaces/http/container/` (`identity_controllers.ts`, `infrastructure.ts`, `platform_controllers.ts`, `secrets_wiring.ts`, `types.ts`). Dentro del directorio solo `secrets_wiring.ts` usa el sufijo `_wiring` y ninguno usa el patrón con punto `*.wiring.ts`.
  - **Guard disfrazado + acoplamiento inverso:** [client_authorization.middleware.ts](../../interfaces/http/middlewares/client_authorization.middleware.ts) realiza autorización (`401/403/404`), no sigue la fábrica `create*`, e importa directamente `extractClientValidationParams` y `mapValidationErrorToHttpStatus` desde [client.controller.ts](../../interfaces/http/rest/v1/oauth2/client.controller.ts) (dependencia inversa `middleware -> controller`).
  - **Duplicación en guards:** [cross_tenant.guard.ts](../../interfaces/http/guards/cross_tenant.guard.ts) y [root_admin.guard.ts](../../interfaces/http/guards/root_admin.guard.ts) duplican `extractGuardTrace` / `extractRootGuardTrace`.
  - **`rest/v1/` schemas y controladores:**
    - `identity/` tiene 3 schemas (`identity.schemas.ts`, `kyc.schemas.ts`, `passkey.schemas.ts`) frente a 1 por módulo en `oauth2/`, `federation/` y `tenants/`.
    - [audit.controller.ts](../../interfaces/http/rest/v1/audit/audit.controller.ts) y [secrets.controller.ts](../../interfaces/http/rest/v1/secrets/secrets.controller.ts) carecen de `*.schemas.ts` Zod y validan manualmente; `secrets.controller.ts` contiene `(req as any).id` (L37, L55).
    - `tenants/` tiene prefijo redundante en `tenant_policy.controller.ts` y `tenant_federation.controller.ts`.
    - Múltiples controllers (`auth`, `user`, `authorize`, `token`, `session`, `federation`) usan `catch (error: any)` o parámetros `any`.

### C. Núcleo (`src/contexts/`), SDK (`sdks/typescript/`) y Pruebas (`tests/`)

- **Simétrico:**
  - `src/contexts/identity/application/slices/` tiene 9 vertical slices simétricos (`auth_users`, `clients`, `federation`, `governance_security`, `kyc`, `oauth2_sessions`, `oidc_discovery`, `passkeys`, `tenants`).
  - `sdks/typescript/src/{resources,types}` guarda paridad 1:1 con todos los endpoints v1 (`*_resource.ts` + `types/*.ts`).
  - `src/` alcanzó **0** ocurrencias de `as any`.
- **Asimétrico / Hace ruido:**
  - **Path Aliases rotos y sin adopción (`ADR-0008`):** [tsconfig.json](../../tsconfig.json) (L16), [jest.config.js](../../jest.config.js) (L28) e [IMPORT_CONVENTIONS.md](../rules/IMPORT_CONVENTIONS.md) apuntan `"@shared/*"` a `src/shared/*`, ruta inexistente tras el traslado a `src/contexts/shared/*`. Además, casi toda la capa `interfaces/http/` y `src/` sigue usando rutas relativas profundas (`../../../../../`).
  - **Núcleo `identity/` puntual:**
    - [repository.ts](../../src/contexts/identity/infrastructure/persistence/repositories/user/repository.ts) rompe el patrón `postgres_*_repository.ts` usado por los demás adaptadores Postgres.
    - [audit_sanitizer.ts](../../src/contexts/identity/domain/security/audit_sanitizer.ts) vive en `domain/security/` aislado de `domain/services/` ([pkce_validator.ts](../../src/contexts/identity/domain/services/pkce_validator.ts)).
    - `domain/value_objects/crypto/{json_web_key.ts, key_id.ts}` agrupa dos archivos bajo `crypto/` en lugar de `<vo>/value.ts` como los demás 9 VOs.
    - Existen `: any` explícitos residuales en `process_federated_callback/handler.ts` (L42, L91), `rsa_key_adapter.ts` (L328-336) y `google_oidc_adapter.ts` (L36).
  - **SDK (`sdks/typescript/`):**
    - Tests mezclados por nombre de recurso (`clients.test.ts`, `tenants.test.ts`, `kyc.test.ts`) vs nombre de flujo (`oauth2_auth_code.test.ts`, `refresh_token.test.ts`).
    - `: any` residuales en [types/common.ts](../../sdks/typescript/src/types/common.ts), [errors.ts](../../sdks/typescript/src/errors.ts) y [config.ts](../../sdks/typescript/src/config.ts).
  - **Pirámide `tests/`:**
    - `tests/unit/identity/application/` conserva carpetas pre-*slices* (`client_registry`, `tenant_policy`, `user`, `oauth2`, `session`, `oidc`) en vez de espejar los 9 slices.
    - `tests/unit/identity/infrastructure/` mezcla 4 tests sueltos en raíz (`test_bcrypt_adapter.ts`, `test_jwt_adapter.ts`, `test_memory_cache_adapter.ts`, `test_memory_security_audit_logger.ts`) con subcarpetas.
    - `tests/integration/identity/` mezcla `interfaces/` (21 files), `oauth2/` (3 files), `federation/` (1 file) y `security/` (mezcla API HTTP con DB/audit).
    - `tests/acceptance/<slice>/` usa `test_*_steps.ts` dependiendo de un patrón global adicional en `jest.config.js`, diferente a `*.test.ts` (`sdk`) y `*.spec.ts(x)` (`e2e`).

### D. Higiene, Tooling y Artefactos

- **ESLint ([eslint.config.mjs](../../eslint.config.mjs)):** `max-lines` y `complexity` solo están en `'error'` para `interfaces/http/**/*.ts`, en `'warn'` para `src/`, `sdks/` e `interfaces/web/`, y `@typescript-eslint/no-explicit-any` no está habilitado todavía.
- **Basura macOS:** Persisten **9 archivos `.DS_Store`** dentro de `.agent/`.
- **Árbol de referencia:** `TREE.txt` raíz ya no existe; la fuente real es únicamente [`.agent/TREE.txt`](../TREE.txt), aunque documentos antiguos mencionan ambos.
- **Artefactos locales ignorados:** `storybook-static/`, `coverage/` y `deployments/tls/certs/` existen en disco local y están correctamente cubiertos por `.gitignore`.

---

## 2. Inconsistencias de Nomenclatura y Casing

| Ruta Exacta Actual | Patrón Actual | Patrón Recomendado |
| :--- | :--- | :--- |
| `interfaces/web/client/contexts/identity/data/api.ts` | Genérico sin contexto ni punto | `interfaces/web/client/contexts/identity/data/identity.api.ts` |
| `interfaces/web/client/contexts/*/data/*_api.ts` (`auth_portal_api`, `platform_api`, `tenant_api`, `kyc_api`, `passkeys_api`, `client_validation_api`) | `snake_case` con `_api.ts` | Patrón unificado con punto: `*.api.ts` (ej. `auth_portal.api.ts`, `kyc.api.ts`, `platform.api.ts`, `tenant.api.ts`) |
| `interfaces/web/client/contexts/*/ui/views/*View.tsx` + `*.stories.tsx` | Archivos planos en `ui/views/` sin carpeta ni `index.ts` | Subcarpetas por vista: `ui/views/<Name>View/{<Name>View.tsx, <Name>View.stories.tsx, index.ts}` |
| `interfaces/http/container.ts` + `interfaces/http/container/*` | Colisión archivo raíz + carpeta; sufijos mixtos (`secrets_wiring.ts` vs `infrastructure.ts`) | `container/build_container.ts` + `container/index.ts` + módulos internos `*.wiring.ts` + `types.ts` |
| `interfaces/http/middlewares/client_authorization.middleware.ts` (`clientAuthorizationMiddleware`) | Ubicado en `middlewares/` con dependencia inversa a controller y sin prefijo `create*` | `interfaces/http/guards/client_authorization.guard.ts` (`createClientAuthorizationGuard`) + helper compartido sin importar controller |
| `interfaces/http/rest/v1/tenants/tenant_{policy,federation}.controller.ts` | Prefijo redundante `tenant_` dentro de carpeta `tenants/` | `policy.controller.ts` y `federation.controller.ts` |
| `interfaces/http/rest/v1/identity/{identity,kyc,passkey}.schemas.ts` | 3 archivos `*.schemas.ts` fragmentados vs 1 por módulo en `oauth2/`, `tenants/`, `federation/` | Un único `<modulo>.schemas.ts` por módulo con entrada (`identity.schemas.ts`, más nuevos `audit.schemas.ts` y `secrets.schemas.ts`) |
| `src/contexts/identity/infrastructure/persistence/repositories/user/repository.ts` | `repository.ts` genérico | `postgres_user_repository.ts` (simétrico con `postgres_*_repository.ts`) |
| `src/contexts/identity/domain/security/audit_sanitizer.ts` | Carpeta aislada `domain/security/` | `src/contexts/identity/domain/services/audit_sanitizer.ts` |
| `src/contexts/identity/domain/value_objects/crypto/{json_web_key,key_id}.ts` | Subcarpeta agrupada `crypto/` | `value_objects/json_web_key/value.ts` y `value_objects/key_id/value.ts` (simétrico con los demás 9 VOs) |
| `tsconfig.json` & `jest.config.js` (`@shared/*`) | Apunta a `src/shared/*` (inexistente) | Apuntar a `src/contexts/shared/*` |
| `tests/unit/identity/application/{user,client_registry,tenant_policy,oauth2,session,oidc}/` | Nombres pre-*slices* | Espejar 1:1 los 9 slices: `auth_users/`, `clients/`, `tenants/`, `oauth2_sessions/`, `oidc_discovery/`, etc. |
| `tests/unit/identity/infrastructure/test_*.ts` (4 sueltos) | En la raíz de `infrastructure/` | Mover a `security/`, `cache/` y `logging/` |
| `tests/{unit,integration,acceptance}/**/test_*.ts` | Prefijo `test_` (`test_*_steps.ts`) en vez de sufijo estándar Jest | Sufijo uniforme: `*.test.ts` en unit/integration/sdk y `*_steps.test.ts` en `acceptance/<slice>/` (o `*.spec.ts` en e2e) |

---

## 3. Tabla de Cambios Físicos Propuestos

| Prioridad / Sub-etapa | Origen | Destino Propuesto | Acción | Motivo | Riesgo |
| :---: | :--- | :--- | :---: | :--- | :---: |
| **2.0 (Higiene y Aliases)** | `.agent/**/.DS_Store` (9 archivos) | Eliminados de disco | **Eliminar** | Higiene de repositorio macOS. | Bajo |
| **2.0 (Higiene y Aliases)** | `tsconfig.json`, `jest.config.js`, `IMPORT_CONVENTIONS.md` (`@shared/* -> src/shared/*`) | Apuntando a `src/contexts/shared/*` | **Corregir** | Reparar alias roto respecto a la ubicación física real. | Bajo |
| **2.0 (Higiene y Aliases)** | `docs/ARCHITECTURE.md` / `.agent/refactors/*` referencias a `TREE.txt` | Únicamente `.agent/TREE.txt` | **Consolidar** | Eliminar referencia fantasma a archivo inexistente en raíz. | Bajo |
| **2.1 (Capa HTTP)** | `interfaces/http/container.ts` + `container/{identity_controllers,infrastructure,platform_controllers,secrets_wiring}.ts` | `container/build_container.ts` + `container/index.ts` + `container/*.wiring.ts` + `types.ts` | **Reestructurar / Renombrar** | Eliminar colisión archivo+carpeta y explicitar Composition Root. | Medio |
| **2.1 (Capa HTTP)** | `interfaces/http/middlewares/client_authorization.middleware.ts` (+ helpers en `client.controller.ts`) | `interfaces/http/guards/client_authorization.guard.ts` + `rest/v1/oauth2/client_validation.helper.ts` (o `rest/v1/shared/`) | **Mover / Desacoplar** | Semántica real de guard + romper dependencia inversa `guard -> controller` + fábrica `create*`. | Medio |
| **2.1 (Capa HTTP)** | `interfaces/http/guards/{cross_tenant,root_admin}.guard.ts` (`extract*Trace`) | Helper compartido en `rest/v1/shared/request_trace.ts` (o `interfaces/http/shared/`) | **Extraer** | Eliminar duplicación entre guards y eliminar `(req as any).id`. | Bajo |
| **2.1 (Capa HTTP)** | `rest/v1/tenants/tenant_{policy,federation}.controller.ts` | `rest/v1/tenants/{policy,federation}.controller.ts` | **Renombrar** | Eliminar prefijo redundante dentro de carpeta `tenants/`. | Bajo |
| **2.1 (Capa HTTP)** | `rest/v1/identity/{kyc,passkey}.schemas.ts` + `audit/` + `secrets/` | Consolidado `identity.schemas.ts` + nuevos `audit.schemas.ts` y `secrets.schemas.ts` (Zod) | **Consolidar / Crear** | Regla simétrica de 1 `<modulo>.schemas.ts` por módulo con validación Zod y tipado estricto. | Medio |
| **2.2 (Frontend)** | `contexts/*/data/*_api.ts` + `identity/data/api.ts` | `*.api.ts` (`identity.api.ts`, `kyc.api.ts`, `passkeys.api.ts`, `client_validation.api.ts`, `auth_portal.api.ts`, `platform.api.ts`, `tenant.api.ts`) | **Renombrar** | Homologar sufijo con punto `*.api.ts` manteniendo `snake_case` no-React. | Bajo |
| **2.2 (Frontend)** | `contexts/{auth,platform,tenant}/ui/views/<Name>View.tsx` + `*.stories.tsx` | `ui/views/<Name>View/{<Name>View.tsx, <Name>View.stories.tsx, index.ts}` | **Agrupar** | Simetría física idéntica con `ui/components/<Name>/`. | Bajo |
| **2.2 (Frontend)** | `identity/ui/components/{LoginForm,PasskeysPanel,KycVerificationPanel}` + paneles interactivos clave de `auth/platform/tenant` | Añadir `<Component>.stories.tsx` en componentes clave/interactivos | **Crear** | Cobertura Storybook consistente sin stories de relleno. | Bajo |
| **2.3 (Núcleo)** | `src/contexts/identity/infrastructure/persistence/repositories/user/repository.ts` | `.../user/postgres_user_repository.ts` | **Renombrar** | Paridad nominal con los otros 7 repositorios Postgres. | Bajo |
| **2.3 (Núcleo)** | `src/contexts/identity/domain/security/audit_sanitizer.ts` | `src/contexts/identity/domain/services/audit_sanitizer.ts` | **Mover** | Consolidar servicios de dominio bajo `domain/services/`. | Bajo |
| **2.3 (Núcleo)** | `src/contexts/identity/domain/value_objects/crypto/{json_web_key,key_id}.ts` | `value_objects/{json_web_key,key_id}/value.ts` | **Reestructurar** | Simetría uniforme `<vo>/value.ts` en los 11 Value Objects. | Bajo |
| **2.4 (Pruebas)** | `tests/unit/identity/application/{user,client_registry,tenant_policy,oauth2,session,oidc}/` | `tests/unit/identity/application/{auth_users,clients,tenants,oauth2_sessions,oidc_discovery,...}/` | **Reagrupar / Renombrar** | Espejo 1:1 con los 9 vertical slices de `src/`. | Medio |
| **2.4 (Pruebas)** | `tests/unit/identity/infrastructure/test_{bcrypt,jwt,memory_cache,memory_security_audit}*.ts` | `tests/unit/identity/infrastructure/{security,cache,logging}/...` | **Mover** | Eliminar archivos sueltos en la raíz de `unit/infrastructure/`. | Bajo |
| **2.4 (Pruebas)** | `tests/integration/identity/{interfaces,oauth2,federation,security}/` | Reagrupación coherente por slice / capa en `tests/integration/identity/` | **Reagrupar** | Corregir mezcla de endpoints HTTP con adaptadores DB/seguridad. | Medio |
| **2.4 (Pruebas)** | `tests/{unit,integration,acceptance}/**/test_*.ts` (+ `jest.config.js`) | Estandarizar a `*.test.ts` y `*_steps.test.ts` (y ajustar `testMatch` en `jest.config.js`) | **Renombrar** | Nomenclatura uniforme Jest en todo el repositorio. | Medio |
| **2.5 (ESLint & Aliases)** | `eslint.config.mjs` + imports `../../../../` en `src/`, `interfaces/`, `sdks/` | Activar `@typescript-eslint/no-explicit-any: 'error'` (y `max-lines`/`complexity` `'error'` en `sdks/`) + migración masiva a `@aliases` (`ADR-0008`) | **Alinear / Endurecer** | Sub-etapa aislada para evitar mezclar reescritura masiva de imports con movimientos físicos. | Medio |

---

## 4. Criterio de Transición hacia el Refinamiento Atómico

No se debe iniciar la fase **Micro / Atómica** (edición de funciones, refactorización de firmas, errores tipados granulares, eliminación final de `: any` internos y casos borde por símbolo) hasta que se cumplan **todos** los siguientes criterios de cierre estructural y físico de la Etapa 2:

1. **Mapa físico congelado y cero colisiones:** `container/`, `guards/`, `rest/v1/`, `interfaces/web/client/contexts/`, `src/contexts/identity/` y toda la pirámide `tests/` tienen su ubicación, sufijos con punto (`*.wiring.ts`, `*.guard.ts`, `*.controller.ts`, `*.schemas.ts`, `*.api.ts`, `*.test.ts`) y agrupaciones 1:1 estabilizadas y reflejadas en [`.agent/TREE.txt`](../TREE.txt).
2. **Grafo de dependencias y aliases íntegro:**
   - `@shared/*` resuelve correctamente a `src/contexts/shared/*` en TypeScript y Jest.
   - Cero dependencias inversas en capa HTTP (ningún guard o middleware importa de un `*.controller.ts`).
   - La migración aislada de imports relativos (`../../../../`) a `@aliases` está ejecutada y validada sin ciclos ni referencias huérfanas.
3. **Contratos de entrada HTTP unificados:** Cada módulo de `rest/v1/` con entrada de usuario o query cuenta con su único `<modulo>.schemas.ts` Zod (incluidos `audit` y `secrets`), y la obtención de `requestId`/`trace` no recurre a `(req as any).id`.
4. **Gate de compilación, lint y pruebas 100% verde después de movimientos y renombres:**
   - `npm run lint`, `npm run build`, `npm run build:web`, `npm run build-storybook`, `npm test`, `npm run test:acceptance`, `npm run test:e2e` y `npm run test:sdk` pasan al 100% con los nuevos `testMatch` y sin ningún archivo huérfano ni omitido por globs.
5. **Activación del radar de tipado estricto (`no-explicit-any: 'error'`):** Una vez cerradas las rutas físicas, activar la regla en [eslint.config.mjs](../../eslint.config.mjs) convierte la lista exacta de errores restantes en el backlog determinista para arrancar el pase micro/atómico archivo por archivo.

---

## 🧭 Secuencia de Ejecución Propuesta (Checklists)

- [x] **Etapa 2 (Auditoría — Solo Lectura):** Mapa de simetrías/asimetrías, nomenclatura, tabla de cambios físicos y validación mediante `/grill-me`.
- [x] **Sub-etapa 2.0 — Higiene, Aliases y Sincronización Documental:**
  - [x] Limpieza de los 9 `.DS_Store` dentro de `.agent/`.
  - [x] Corrección de `@shared/*` -> `src/contexts/shared/*` en `tsconfig.json`, `jest.config.js` e `IMPORT_CONVENTIONS.md`.
  - [x] Consolidación de referencias de árbol hacia `.agent/TREE.txt`.
- [x] **Sub-etapa 2.1 — Capa HTTP (`interfaces/http/`):**
  - [x] Reestructuración de `container.ts` + `container/` hacia `container/build_container.ts`, `container/index.ts` y `*.wiring.ts` + `types.ts`.
  - [x] Migración de `client_authorization.middleware.ts` -> `guards/client_authorization.guard.ts` + `createClientAuthorizationGuard` y desacoplamiento de helpers de `client.controller.ts`.
  - [x] Extracción de helper compartido de `request_trace` en guards y eliminación de `(req as any).id` en `secrets.controller.ts`.
  - [x] Renombres en `rest/v1/tenants/` (`policy.controller.ts`, `federation.controller.ts`), consolidación `identity.schemas.ts` y creación de `audit.schemas.ts` + `secrets.schemas.ts`.
- [x] **Sub-etapa 2.2 — Frontend (`interfaces/web/client/`):**
  - [x] Renombre unificado a `*.api.ts` en `contexts/*/data/`.
  - [x] Agrupación `ui/views/<Name>View/{<Name>View.tsx, <Name>View.stories.tsx, index.ts}`.
  - [x] Stories faltantes en `identity/ui/components/` + stories selectivas en paneles interactivos clave.
- [x] **Sub-etapa 2.3 — Núcleo (`src/contexts/identity/`):**
  - [x] `repositories/user/repository.ts` -> `postgres_user_repository.ts`.
  - [x] `domain/security/audit_sanitizer.ts` -> `domain/services/audit_sanitizer.ts`.
  - [x] `domain/value_objects/crypto/{json_web_key,key_id}.ts` -> `value_objects/{json_web_key,key_id}/value.ts`.
- [x] **Sub-etapa 2.4 — Pirámide de Pruebas (`tests/`):**
  - [x] Alineación 1:1 de `tests/unit/identity/application/` con los 9 slices.
  - [x] Ubicación de los 4 archivos sueltos de `tests/unit/identity/infrastructure/` en subcarpetas (`security/`, `cache/`, `logging/`).
  - [x] Reagrupación coherente de `tests/integration/identity/` por slice / capa.
  - [x] Renombre uniforme a `*.test.ts` y `*_steps.test.ts` + ajuste de `testMatch` en `jest.config.js` y verificación integral de suites.
- [x] **Sub-etapa 2.5 — Endurecimiento ESLint, Adopción Masiva de `@aliases` y Sincronización Final:**
  - [x] Adopción masiva de `@aliases` (`ADR-0008`) en `src/`, `interfaces/` y `tests/`.
  - [x] Activación de `@typescript-eslint/no-explicit-any: 'error'` en `eslint.config.mjs` (84 errores expuestos como backlog de Etapa 3; `max-lines`/`complexity` en `'error'` en `sdks/`), regeneración de `.agent/TREE.txt` y gate de transición completo.
- [x] **Etapa 3 — Pase Micro / Atómico:**
  - [x] **Sub-etapa 3.1:** Erradicados los 50 `: any` en `interfaces/http/`, `interfaces/web/` y `sdks/typescript/src/`.
  - [x] **Sub-etapa 3.2:** Erradicados los 34 `: any` en `src/contexts/identity/` (`npm run lint` con **0 errores**).
  - [x] **Sub-etapa 3.3:** Resueltos todos los warnings (`complexity`, `max-lines`, `no-unused-vars`) en `src/` y `tests/`, incluyendo mejoras `/grill-me` (fixtures sin hardcodeo, errores explícitos en lugar de `null` silencioso, logging en `catch`).
  - [x] **Sub-etapa 3.4:** Resueltos los warnings en `interfaces/web/client/` (`auth/`, `identity/`, `platform/`, `tenant/`), configuración web **fail-closed** sin URIs/códigos dev hardcodeados, endurecimiento ESLint (`'error'` en `src/` e `interfaces/web/`), sincronización de `.agent/TREE.txt` y Gate Final completo.
