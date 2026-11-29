---
id: REFACTOR-02
title: "Auditoría Física y Refactor Arquitectónico Profundo (Macro → Meso → Micro/Atómico)"
status: refactor_02_completed
created_at: "2026-11-28T13:33:00-03:00"
updated_at: "2026-11-28T22:35:00-03:00"
source_tree: "../TREE.txt"
previous_roadmap: "./ROADMAP.md"
bounded_contexts:
  - identity
  - shared
stages:
  - "Etapa 0: Auditoría Física y Arquitectónica Detallada (Completada - Solo Lectura)"
  - "Etapa 1: Higiene, Postgres Local (bootstrap vs migrations) y scripts/infra/tests/"
  - "Etapa 2: Capa HTTP (middlewares/guards con puntos, container.ts, routes.ts por módulo y ESLint)"
  - "Etapa 3: Estandarización de Frontend (ComponentName/, ui/hooks/, App.tsx + api_client)"
  - "Etapa 4: Núcleo identity y shared (shared/infrastructure, ports *_port.ts, vertical slices)"
  - "Etapa 5: SDK completo, tests/acceptance/ por slice y Pase Micro/Atómico"
---

# 🏛️ Roadmap de Refactor Físico y Arquitectónico v2 (`identity-service`)

Documento maestro persistido al cierre de la **Etapa 0 (Auditoría Física y Arquitectónica — Solo Lectura)** sobre el árbol real post-`REFACTOR-01` (278 directorios, 602 archivos en `../TREE.txt`) y validado mediante entrevista **`/grill-me`**.

---

## ✅ Decisiones Arquitectónicas Consensuadas (`/grill-me`)

1. **Higiene, SQL `initdb.d/` y `scripts/` (Eje 1):**
   - Limpiar los 135 archivos `.DS_Store` locales del disco y mantener `TREE.txt` / `.agent/TREE.txt` sincronizados.
   - Separar `infrastructure/local/initdb.d/` en `infrastructure/local/postgres/bootstrap/` (`001..004` con templates/envsubst o `psql -v`) y `infrastructure/local/postgres/migrations/` (`001..011-*.sql`), orquestados por un único entrypoint `initdb.d/00-init.sh` (dado que `postgres:16-alpine` solo lee el primer nivel de `/docker-entrypoint-initdb.d/`).
   - Actualizar `scripts/dev/db-reset.ts` para descubrir y ejecutar dinámicamente todas las migraciones `*.sql` (corrigiendo la lista hardcodeada actual que omite `009..015`).
   - Mantener `kebab-case` en `scripts/{dev,infra,showcase}/` y mover `scripts/infra/test-*.sh` → `scripts/infra/tests/`.

2. **Capa HTTP (`interfaces/http/`) y Gobernanza de `server.ts` (Eje 2):**
   - Separar guards de middlewares y adoptar sufijos con puntos:
     - `interfaces/http/middlewares/*.middleware.ts` (`auth`, `client_authorization`, `tenant_context`, `trace_context`).
     - `interfaces/http/guards/*.guard.ts` (`cross_tenant.guard.ts`, `root_admin.guard.ts`).
   - Extraer *Composition Root* a `interfaces/http/container.ts`, extraer `/api/v1/ops/reseed-dev-sessions` a `rest/v1/ops/ops.controller.ts`, y modularizar rutas en `rest/v1/<context>/routes.ts` dejando `server.ts` < 150 líneas.
   - Estandarizar `*.controller.ts` y `*.schemas.ts` (Zod en `passkey`, `kyc`, `tenants`) e imponer ESLint `max-lines` (<= 300) + `complexity` (<= 10) en CI.

3. **Frontend (`interfaces/web/client/`) (Eje 3):**
   - Agrupar pares componente + story en carpeta propia (`ComponentName/{ComponentName.tsx, ComponentName.stories.tsx, index.ts}`).
   - Separar `contexts/identity/data/queries.ts` moviendo `useUserProfile` a `contexts/identity/ui/hooks/useUserProfile.ts` y dejando el caché/fetcher en `data/`.
   - Migrar `App.tsx:fetchProfile` para delegar en `shared/api_client.ts` (`apiRequest`), preservando propagación W3C (`X-Request-ID`, `traceparent`).

4. **Núcleo `src/contexts/identity/` y `shared/` (Eje 4):**
   - Mover `in_memory_health_adapter.ts` e `in_memory_metrics_adapter.ts` desde `shared/domain/` hacia `shared/infrastructure/`.
   - Desacoplar `audit_event_builder.ts` de `shared/infrastructure/tracing/` mediante `TraceContextReaderPort` en `shared/domain/tracing/` y ubicarlo en `application/services/audit_event_builder.ts`.
   - Homologar sufijo `*_port.ts` en `application/ports/` y mover `external_identity_provider_port.ts` → `domain/ports/federation/`.
   - Reagrupar `application/` por **vertical slice** (`application/slices/<slice>/{commands,queries,dtos}/`) con `command.ts` / `query.ts` / `dto.ts` consistentes.

5. **SDK (`sdks/typescript/`) y `tests/acceptance/` (Eje 5):**
   - Ampliar `sdks/typescript/src/` con los `resources` y `types` faltantes (`clients`, `bindings`, `tenants`, `passkeys`, `kyc`, `governance`) + tests y `README.md`s.
   - Agrupar `tests/acceptance/` (`features/` y `step_defs/`) por slice en `tests/acceptance/<slice>/` manteniendo compatibilidad con `jest.config.js` (`*_steps.test.ts` o ajuste de `testMatch`).

---

## 🧩 Matriz de Completitud de *Slices* (Diagnóstico Etapa 0 — `REFACTOR-02`)

| Slice / Feature | `interfaces/http` (Driver + Routes) | `application` (Commands / Queries / DTOs) | `domain` (Entities / VOs / Ports) | `infrastructure` (Persistence / Adapters) | `interfaces/web` (Client) | `sdks/typescript` | `tests/` (4 Capas) | Estado | Brechas / Redundancias Detectadas |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| **Auth & Users** (`US-01, 02, 06, 32`) | `auth_controller.ts`, `user_controller.ts` (rutas en `server.ts`) | `register_user`, `login_user`, `get_user_profile`, `update_user_profile`, `delete_user` | `User`, `Email`, `PhoneNumber`, `TenantId`, `UserRepositoryPort` | `PostgresUserRepository`, `InMemoryUserRepository` | `RegisterForm`, `LoginForm`, `UserProfileCard`, `data/{api,queries}.ts` | `AuthResource`, `UsersResource` | Unit, Int, BDD, E2E | **Alto** | `App.tsx:fetchProfile` usa `fetch` directo; `queries.ts` mezcla caché + hook; `login_user` sin `command.ts`; rutas en `server.ts`. |
| **Client Registry & M2M** (`US-03, 04, 28`) | `client_controller.ts`, `token_controller.ts` | `register_client`, `update_client`, `rotate_client_secret`, `list_clients`, `validate_client_origin`, `authenticate_client_m2m` | `ClientApplication`, `ClientId`, `ClientSecret`, `OriginDomain`, `Scope`, `GrantType` | `Postgres/InMemoryClientApplicationRepository` | `ClientAuthorizationGuard`, `ClientRegistryPanel`, `M2mPlaygroundPanel` | Solo `OAuth2Resource` (`validateOrigin`, `token`) | Unit, Int, BDD, E2E | **Medio-Alto** | Falta `ClientsResource` en SDK (CRUD + rotación); llamadas HTTP directas en `ClientRegistryPanel.tsx`. |
| **Client-Tenant Bindings & `/auth/config`** (`US-29, 31`) | `client_bindings_controller.ts`, `auth_controller.getAuthConfig` | `create/update/revoke_client_tenant_binding`, `list_client_tenant_bindings`, `resolve_client_tenant_context`, `get_public_auth_config` | `ClientTenantBinding`, `ClientTenantBindingRepositoryPort` | `Postgres/InMemoryClientTenantBindingRepository` | `ClientBindingsPanel` | **Ausente** | Unit, Int, BDD, E2E | **Medio** | Sin cobertura en `sdks/typescript`; rutas en `server.ts`. |
| **OAuth2 PKCE & Sessions** (`US-08, 09`) | `authorize_controller.ts`, `session_controller.ts`, `token_controller.ts` | `issue/exchange_authorization_code`, `rotate_refresh_token`, `revoke_session` | `AuthorizationCode`, `RefreshSession`, `PkceValidator` | `InMemoryAuthorizationCodeRepository`, `InMemoryRefreshSessionRepository` | `PkceAndSessionsPanel` | `OAuth2Resource` (`buildAuthorizationUrl`, `exchange`, `refresh`, `revoke`) | Unit, Int, BDD, E2E | **Alto** | `dto.ts` locales vs `application/dtos/`; `Authorize`/`Token`/`Refresh` sin persistencia Postgres (solo InMemory). |
| **OIDC Discovery & JWKS** (`US-07`) | `discovery_controller.ts` | `get_openid_configuration`, `get_jwks` | `JsonWebKey`, `KeyId`, `AsymmetricKeyProviderPort` | `RsaKeyAdapter` | `OidcDiscoveryPanel` | `DiscoveryResource` | Unit, Int, BDD, E2E | **Completo** | Solo falta `routes.ts` propio y `query.ts` explícitos. |
| **Federation & Tenant IdPs** (`US-10, 11, 33, 34`) | `federation/federation_controller.ts`, `tenants/tenant_federation_controller.ts` | `generate_federated_login_url`, `process_federated_callback`, `link_or_provision_federated_user`, `register/remove/list_tenant_federated_provider` | `FederatedIdentity`, `TenantFederatedProvider`, `ExternalIdentityProviderPort` | `GoogleOidcAdapter`, `MicrosoftEntraAdapter`, `GenericOidcAdapter`, `FederationStateManager`, `AesGcmSecretCipher`, Postgres/InMemory repos | `FederationPanel`, `TenantFederatedProvidersPanel` | `FederationResource` (solo login/callback) | Unit, Int, BDD, E2E | **Medio-Alto** | Falta gestión de `tenant_federated_providers` en SDK; `external_identity_provider_port.ts` fuera de subcarpeta en `domain/ports/`. |
| **Tenant Policies** (`US-30`) | `tenants/tenant_policy_controller.ts` | `get_tenant_policy`, `upsert_tenant_policy` | `TenantPolicy`, `TenantPolicyRepositoryPort` | `Postgres/InMemoryTenantPolicyRepository` | `TenantPolicyPanel`, `TenantPoliciesPanel` | **Ausente** | Unit, Int, BDD, E2E | **Medio** | Sin `TenantsResource` en SDK; falta `schemas.ts` Zod en `tenants/`. |
| **Passkeys WebAuthn** (`US-35, 36`) | `identity/passkey_controller.ts` | `begin/verify_passkey_registration`, `begin/verify_passkey_authentication`, `list_passkeys`, `revoke_passkey`, `dtos/passkey/dto.ts` | `WebAuthnCredential`, `WebAuthnCredentialRepositoryPort` | `SimpleWebAuthnVerifierAdapter`, `Postgres/InMemoryWebAuthnCredentialRepository` | `PasskeysPanel` | **Ausente** | Unit, Int, BDD, E2E | **Medio-Alto** | Sin `PasskeysResource` en SDK; falta `schemas.ts` Zod en `passkey_controller.ts`. |
| **KYC Verification** (`US-37`) | `identity/kyc_controller.ts` | `start_kyc_verification`, `process_kyc_webhook`, `get_kyc_status`, `KycClaimsResolver`, `dtos/kyc/dto.ts` | `UserKycVerification`, `UserKycVerificationRepositoryPort` | `DeterministicKycAdapter`, `Postgres/InMemoryUserKycVerificationRepository` | `KycVerificationPanel` | **Ausente** | Unit, Int, BDD, E2E | **Medio-Alto** | Sin `KycResource` en SDK; falta `schemas.ts` Zod en `kyc_controller.ts`. |
| **Secrets, Audit & Platform Governance** (`US-16, 17, 19, 26`) | `secrets_controller.ts`, `audit_controller.ts`, `platform_controller.ts` | `get_secrets_status`, `rotate_signing_key`, `rotate_db_credentials`, `list_security_audit_events`, `get_platform_posture`, `audit_event_builder.ts` | `SecurityAuditLoggerPort` (en app), `audit_sanitizer.ts` | `DynamicPostgresPoolManager`, `SecretWatcherService`, `Console/InMemorySecurityAuditLogger` | `VaultAndRotationPanel`, `AuditExplorerPanel`, `SecurityPosturePanel`, `SreObservabilityPanel` | **Ausente** | Unit, Int, E2E | **Medio** | `audit_event_builder.ts` importa `shared/infrastructure/tracing/`; falta `GovernanceResource` en SDK; `ops/reseed-dev-sessions` inline en `server.ts`. |
| **Health, Telemetry & Tracing** (`US-20, 21, 22`) | `health/health_controller.ts`, `health/metrics_controller.ts` | — | `shared/domain/{health,telemetry,tracing}` (incluye 2 `InMemory*Adapter`) | `shared/infrastructure/{health,telemetry,tracing}` | `SreObservabilityPanel` | — | Unit, Int, BDD | **Medio** | `InMemoryHealthAdapter` e `InMemoryMetricsAdapter` mal ubicados en `shared/domain/`. |

---

## 📋 Tabla Consolidada de Cambios Físicos Propuestos

| Etapa | Origen | Destino propuesto | Acción | Motivo | Riesgo |
| :---: | :--- | :--- | :---: | :--- | :---: |
| **Etapa 1** (Higiene, DB & Scripts) | `.DS_Store` (135 copias en disco) | Eliminados del árbol local | **Limpiar** | Higiene de workspace macOS sin ruido en disco. | Bajo |
| **Etapa 1** (Higiene, DB & Scripts) | `infrastructure/local/initdb.d/001..004.sh` y `005..015.sql` | `infrastructure/local/postgres/bootstrap/*` + `infrastructure/local/postgres/migrations/001..011-*.sql` + `initdb.d/00-init.sh` + runner dinámico en `scripts/dev/db-reset.ts` | **Reestructurar / Corregir** | Separar bootstrap Docker (`envsubst`/`psql -v`) de migraciones SQL puras y corregir `db-reset.ts` que omite `009..015`. | Medio |
| **Etapa 1** (Higiene, DB & Scripts) | `scripts/infra/test-*.sh` (4 scripts) | `scripts/infra/tests/test-*.sh` (+ actualizar `package.json` y `ROOT_DIR`) | **Mover** | Separar scripts operativos (`deploy`, `floci-proxy`) de runners de verificación infra. | Bajo |
| **Etapa 2** (HTTP, Rutas & Gobernanza) | `interfaces/http/middlewares/{cross_tenant_guard.ts,require_root_admin.ts}` | `interfaces/http/guards/{cross_tenant.guard.ts,root_admin.guard.ts}` | **Mover / Renombrar** | Separar guards de autorización/aislamiento de middlewares usando sufijos con puntos. | Bajo |
| **Etapa 2** (HTTP, Rutas & Gobernanza) | `interfaces/http/middlewares/*_middleware.ts` | `interfaces/http/middlewares/*.middleware.ts` | **Renombrar** | Homologar notación con puntos (`*.middleware.ts` / `*.guard.ts`) en `interfaces/http/`. | Bajo |
| **Etapa 2** (HTTP, Rutas & Gobernanza) | `interfaces/http/server.ts` (1.147 ln) | `interfaces/http/container.ts` + `interfaces/http/rest/v1/<context>/routes.ts` + `rest/v1/ops/ops.controller.ts` + `server.ts` (< 150 ln) + ESLint `max-lines`/`complexity` | **Extraer / Modularizar** | Eliminar archivo monolítico de 1.147 líneas, aislar composition root y blindar límite en CI. | Medio |
| **Etapa 2** (HTTP, Rutas & Gobernanza) | `interfaces/http/rest/v1/*/{*_controller,schemas}.ts` | `interfaces/http/rest/v1/*/{*.controller,*.schemas,routes}.ts` | **Estandarizar / Completar Zod** | Uniformar sufijos con puntos y dotar de validación Zod a `passkey`, `kyc` y `tenants`. | Bajo |
| **Etapa 3** (Frontend `interfaces/web/client/`) | `contexts/*/ui/{views,components}/*` planos + `identity/data/queries.ts` | Subcarpetas por componente (`ComponentName/{ComponentName.tsx,ComponentName.stories.tsx,index.ts}`), `identity/ui/hooks/useUserProfile.ts`, `identity/data/profile_cache.ts` | **Agrupar / Separar** | Co-ubicar componente + story, separar hooks React de capa `data/` y unificar exports. | Bajo |
| **Etapa 3** (Frontend `interfaces/web/client/`) | `interfaces/web/client/App.tsx` (`fetchProfile` con `fetch` directo) | `App.tsx` delegando en `shared/api_client.ts` (`apiRequest`) | **Alinear** | Garantizar propagación W3C (`X-Request-ID`, `traceparent`) en todas las llamadas web. | Bajo |
| **Etapa 4** (Núcleo `identity` & `shared`) | `src/contexts/shared/domain/{health,telemetry}/in_memory_*_adapter.ts` | `src/contexts/shared/infrastructure/{health,telemetry}/in_memory_*_adapter.ts` | **Mover** | Sacar adaptadores concretos de `shared/domain/` hacia `shared/infrastructure/`. | Bajo |
| **Etapa 4** (Núcleo `identity` & `shared`) | `src/contexts/identity/application/security/audit_event_builder.ts` | `src/contexts/identity/application/services/audit_event_builder.ts` + `shared/domain/tracing/trace_context_reader_port.ts` | **Mover / Desacoplar** | Eliminar dependencia directa desde `application/` hacia `shared/infrastructure/tracing/`. | Bajo |
| **Etapa 4** (Núcleo `identity` & `shared`) | `src/contexts/identity/application/ports/*` y `domain/ports/external_identity_provider_port.ts` | Estandarizar sufijo `*_port.ts` y mover `external_identity_provider_port.ts` → `domain/ports/federation/` | **Renombrar / Mover** | Previsibilidad y nomenclatura única en todos los puertos de entrada/salida. | Bajo |
| **Etapa 4** (Núcleo `identity` & `shared`) | `src/contexts/identity/application/{commands,queries,dtos}/*` (44 carpetas planas + `dto.ts` mixtos) | `src/contexts/identity/application/slices/<slice>/{commands,queries,dtos}/` con `command.ts`/`query.ts` + `handler.ts` + `dto.ts` consistentes | **Reagrupar por Vertical Slice** | Cohesión por subdominio/slice eliminando la fragmentación de 44 carpetas planas en raíz. | Medio |
| **Etapa 5** (`sdks/typescript` & `tests/acceptance`) | `sdks/typescript/src/{resources,types,client.ts}` | Añadir `clients`, `bindings`, `tenants`, `passkeys`, `kyc`, `governance` resources/types + tests + `README.md`s | **Ampliar / Alinear** | Paridad completa del SDK TypeScript con la API REST v1 actual. | Medio |
| **Etapa 5** (`sdks/typescript` & `tests/acceptance`) | `tests/acceptance/{features,step_defs}/` (24+24 planos) | `tests/acceptance/<slice>/{*.feature,*_steps.test.ts}` (o ajuste en `jest.config.js` para `*_steps.ts`) | **Agrupar por Slice** | Simetría 1:1 de escenarios Gherkin y step definitions con cada slice de dominio. | Bajo |

---

## 🧭 Secuencia de Ejecución Propuesta (Checklists)

- [x] **Etapa 0 — Auditoría Física y Arquitectónica Detallada (Solo Lectura):** Inspección transversal de los 5 ejes, matriz de completitud de *slices* y validación de decisiones mediante `/grill-me`.
- [x] **Etapa 1 — Higiene, Postgres Local (`bootstrap` vs `migrations`) y `scripts/infra/tests/`:**
  - [x] **1.1:** Limpieza de archivos `.DS_Store` locales en disco y validación de `.gitignore`.
  - [x] **1.2:** Reestructuración de `infrastructure/local/initdb.d/` → `infrastructure/local/postgres/{bootstrap,migrations}/` con entrypoint `initdb.d/00-init.sh` (`envsubst` / `psql -v`), renumeración `001..011-*.sql`, y actualización de `scripts/dev/db-reset.ts` para ejecutar dinámicamente todas las migraciones `*.sql`.
  - [x] **1.3:** Movimiento de `scripts/infra/test-*.sh` → `scripts/infra/tests/`, ajuste de `ROOT_DIR`, actualización de `package.json` y sincronización de `TREE.txt` / `.agent/TREE.txt`.
- [x] **Etapa 2 — Capa HTTP (`interfaces/http/`), `container.ts`, Rutas Modulares y ESLint Guardrails:**
  - [x] **2.1:** Separación y renombre con puntos de `interfaces/http/middlewares/*.middleware.ts` y `interfaces/http/guards/{cross_tenant,root_admin}.guard.ts`.
  - [x] **2.2:** Extracción de *Composition Root* a `interfaces/http/container.ts` y `POST /api/v1/ops/reseed-dev-sessions` a `rest/v1/ops/ops.controller.ts`.
  - [x] **2.3:** Extracción de módulos `routes.ts` por recurso en `interfaces/http/rest/v1/<context>/` y agregador de rutas (reduciendo `server.ts` a `< 150` líneas).
  - [x] **2.4:** Estandarización `*.controller.ts` / `*.schemas.ts` (añadiendo Zod en `passkey`, `kyc`, `tenants`) y configuración de ESLint (`max-lines <= 300`, `complexity <= 10`) en script `lint` + CI, más sincronización de `TREE.txt` / `.agent/TREE.txt`.
- [x] **Etapa 3 — Estandarización de Frontend (`interfaces/web/client/`):**
  - [x] **3.1:** Reagrupación en subcarpetas por componente (`ComponentName/{ComponentName.tsx, ComponentName.stories.tsx, index.ts}`) en `contexts/{identity,auth,platform,tenant}/ui/components/`.
  - [x] **3.2:** Separación de `contexts/identity/data/queries.ts` en `data/profile_cache.ts` + `ui/hooks/useUserProfile.ts`.
  - [x] **3.3:** Migración de `App.tsx:fetchProfile` a `shared/api_client.ts` (`apiRequest`), extracción de llamadas HTTP directas en paneles de `auth/`, `platform/` y `tenant/` hacia `data/`, y verificación con `npm run build:web && npm run build-storybook && npm run test:e2e`.
- [x] **Etapa 4 — Núcleo `src/contexts/identity/` y `shared/` (Macro → Meso):**
  - [x] **4.1:** Mover `in_memory_{health,metrics}_adapter.ts` desde `shared/domain/` hacia `shared/infrastructure/{health,telemetry}/` y definir `TraceContextReaderPort` en `shared/domain/tracing/`.
  - [x] **4.2:** Mover `audit_event_builder.ts` → `application/services/` inyectando `TraceContextReaderPort`; estandarizar sufijo `*_port.ts` en `application/ports/` y mover `external_identity_provider_port.ts` → `domain/ports/federation/`.
  - [x] **4.3:** Reagrupar `application/{commands,queries,dtos,services}/` bajo `application/slices/<slice>/` con `command.ts` / `query.ts` / `dto.ts` consistentes en cada caso de uso, y sincronizar `TREE.txt` / `.agent/TREE.txt`.
- [x] **Etapa 5 — `sdks/typescript/`, `tests/acceptance/` y Pase Micro / Atómico Final:**
  - [x] **5.1:** Implementar recursos faltantes en `sdks/typescript/src/` (`clients`, `bindings`, `tenants`, `passkeys`, `kyc`, `governance`), tipos, tests unitarios y actualizar `client.ts` + `README.md`s.
  - [x] **5.2:** Agrupar los 24 `.feature` y 24 `step_defs` de `tests/acceptance/` por slice de negocio en `tests/acceptance/<slice>/` (con `*_steps.test.ts` o ajuste de `testMatch` en `jest.config.js`).
  - [x] **5.3:** Pase Micro / Atómico *slice por slice* (errores tipados homogéneos eliminando `(err as any).statusCode = 404`, invariantes de Value Objects/Aggregates, casos borde por símbolo/función).
  - [x] **5.4:** Verificación integral (`npm run lint && npm run build && npm run build:web && npm test && npm run test:e2e && npm run test:acceptance && npm run test:sdk`) y sincronización final de `TREE.txt` / `.agent/TREE.txt`.

---

## 🏁 Cierre de REFACTOR-02 y Estado Final

El proyecto **`REFACTOR-02` (Auditoría Física y Refactor Arquitectónico Profundo: Macro → Meso → Micro/Atómico)** ha sido completado exitosamente a través de sus 5 etapas continuas sin breaking changes en la API REST, en el SDK ni en el Frontend Web:

1. **Etapa 1 (`6d8ff17`):** Higiene de `.DS_Store`, estandarización de scripts de infraestructura en `scripts/infra/tests/`, y separación de `postgres/bootstrap/` vs `postgres/migrations/` con un único runner dinámico `scripts/dev/db-reset.ts`.
2. **Etapa 2 (`235ab79`):** Modularización completa de la capa HTTP. Reducción de `server.ts` de 1.147 líneas a <150 líneas, separación de `middlewares/*.middleware.ts` y `guards/*.guard.ts`, extracción del Composition Root `container.ts` y límites estrictos de ESLint (`max-lines <= 300`, `complexity <= 10`).
3. **Etapa 3 (`9f2f7d4`):** Estandarización de componentes Frontend en `ComponentName/{ComponentName.tsx, ComponentName.stories.tsx, index.ts}`, separación de hooks (`useUserProfile.ts`) y delegación en `shared/api_client.ts` (`apiRequest`) con propagación W3C.
4. **Etapa 4 (`7f64edc`, `d989b87`):** Reestructuración profunda de `src/contexts/identity/application/slices/` en 9 vertical slices coherentes (`command.ts`, `query.ts`, `handler.ts`, `dto.ts`), normalización de puertos `*_port.ts` y eliminación de comandos y queries desorganizados en la raíz de aplicación.
5. **Etapa 5 (`f0e6147`, `43201e6`, `e09a564`, `c2a2b8d`, `bcf254b`, `b115f5c`):**
   - **5.1:** Paridad 1:1 del SDK TypeScript con 6 nuevos recursos (`clients`, `bindings`, `tenants`, `passkeys`, `kyc`, `governance`), soporte de `PATCH` en transportes, 69 tests y documentación actualizada.
   - **5.2:** Reorganización simétrica de los 24 `.feature` y 24 `test_*_steps.ts` bajo `tests/acceptance/<slice>/`.
   - **5.3:** Pase micro/atómico eliminando todos los errores ad-hoc y reemplazándolos con errores tipados (`ResourceNotFoundError`, `ResourceConflictError`), erradicando `as any` en todo `src/` (0 ocurrencias) y blindando invariantes de entidades y handlers con pruebas unitarias focalizadas.
   - **5.4:** Verificación exhaustiva completa de las 6 capas de validación y sincronización canónica de `.agent/TREE.txt`.
