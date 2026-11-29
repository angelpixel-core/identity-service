---
id: REFACTOR-04
title: "Alineación Estructural de Frontend (Web/Design System/Storybook), Contenedor HTTP y Suite de Tests"
status: completed
created_at: "2026-11-29T15:55:00-03:00"
updated_at: "2026-11-29T17:18:00-03:00"
source_tree: "../TREE.txt"
previous_roadmap: "./ROADMAP_V3.md"
branch: "refactor/v4-frontend-tests-alignment"
bounded_contexts:
  - identity
  - shared
  - interfaces/http
  - interfaces/web
stages:
  - "Etapa 4.1: Rama Git, Unificación de Contenedor HTTP (*.wiring.ts) y Estructura/Nomenclatura Web (<sujeto>.<rol>.ts + BoundedShell)"
  - "Etapa 4.2: Extracción de SVGs a design-system/components/M3Icons/ y Cobertura 100% de Storybook (12 nuevas *.stories.tsx)"
  - "Etapa 4.3: Alineación de tests/unit/ por Slices, Deduplicación de tests/integration/ y Unificación de Sufijo *.test.ts(x) en tests/e2e/"
  - "Etapa 4.4: Sincronización de .agent/TREE.txt, Cierre de ROADMAP_V4.md y Gate Final Completo"
---

# 🏛️ Roadmap de Refactor v4 (`identity-service`)

Documento maestro consolidado a partir de la revisión arquitectónica V4 (consumida y eliminada al cierre), la auditoría sobre [`.agent/TREE.txt`](../TREE.txt) y las 7 decisiones arquitectónicas cerradas mediante **`/grill-me`**.

---

## 🎯 Decisiones Arquitectónicas Acordadas (`/grill-me`)

1. **Rama de Trabajo y Contenedor HTTP (`interfaces/http/container/`):**
   - Trabajar sobre una nueva rama `refactor/v4-frontend-tests-alignment` creada desde `main`.
   - Unificar la nomenclatura de módulos de wiring en `interfaces/http/container/`:
     - `identity_controllers.wiring.ts` → `identity.wiring.ts`
     - `platform_controllers.wiring.ts` → `platform.wiring.ts`
     - Manteniendo `infrastructure.wiring.ts`, `secrets.wiring.ts`, `types.ts`, `build_container.ts` e `index.ts` al mismo nivel plano.

2. **Nomenclatura `<sujeto>.<rol>.ts` y Encapsulación en `interfaces/web/client/`:**
   - Aplicar `<sujeto>.<rol>.ts` en los módulos de soporte web que aún usaban guion bajo para el rol:
     - `contexts/identity/data/profile_cache.ts` → `profile.cache.ts`
     - `shared/api_client.ts` → `api.client.ts`
     - `shared/config/web_runtime_config.ts` → `web_runtime.config.ts`
   - Encapsular `shell/BoundedShell.tsx` en su propia carpeta `shell/BoundedShell/BoundedShell.tsx` + `shell/BoundedShell/index.ts` (alineado con `<Name>/<Name>.tsx` + `index.ts`).
   - Mantener los hooks React con la convención estándar (`useUserProfile.ts`).

3. **Catálogo de Íconos SVG en el Design System (`M3Icons`):**
   - Crear `interfaces/web/client/design-system/components/M3Icons/` con `M3Icons.tsx`, `M3Icons.stories.tsx` e `index.ts` (en simetría directa con `M3Primitives/`, sin crear subcarpetas `atoms/` vacías).
   - Extraer y consolidar los 14 `<svg>` embebidos detectados en:
     - `AuditExplorerTable.tsx` y `SreObservabilitySections.tsx` (`CopyIcon` duplicado)
     - `AuditExplorerPanel.tsx` (3 íconos de acción: Live dot, Pause, Refresh)
     - `AuthPortalSections.tsx` (`ChevronDownIcon`)
     - `BoundedShell.tsx` (6 `NavIcon`: `shield`, `key`, `users`, `lock`, `activity`, `layers`)

4. **Cobertura 100% de Storybook en Componentes Visuales (`*.stories.tsx`):**
   - Completar las **12 historias faltantes** (los 10 paneles de `contexts/{auth,platform,tenant}/ui/components/` + `BoundedShell` + `M3Icons`), sin crear stories artificiales en carpetas no visuales (`data/`, `domain/`, `hooks/`, `shared/`):
     - `design-system/components/M3Icons/M3Icons.stories.tsx`
     - `shell/BoundedShell/BoundedShell.stories.tsx`
     - `contexts/auth/ui/components/FederationPanel/FederationPanel.stories.tsx`
     - `contexts/auth/ui/components/OidcDiscoveryPanel/OidcDiscoveryPanel.stories.tsx`
     - `contexts/platform/ui/components/AuditExplorerPanel/AuditExplorerPanel.stories.tsx`
     - `contexts/platform/ui/components/ClientBindingsPanel/ClientBindingsPanel.stories.tsx`
     - `contexts/platform/ui/components/SecurityPosturePanel/SecurityPosturePanel.stories.tsx`
     - `contexts/platform/ui/components/SreObservabilityPanel/SreObservabilityPanel.stories.tsx`
     - `contexts/platform/ui/components/TenantPoliciesPanel/TenantPoliciesPanel.stories.tsx`
     - `contexts/tenant/ui/components/ClientRegistryPanel/ClientRegistryPanel.stories.tsx`
     - `contexts/tenant/ui/components/TenantFederatedProvidersPanel/TenantFederatedProvidersPanel.stories.tsx`
     - `contexts/tenant/ui/components/TenantPolicyPanel/TenantPolicyPanel.stories.tsx`

5. **Alineación de `tests/unit/` por *Slices* y Unificación de `tests/unit/interfaces/`:**
   - Alinear las subcarpetas de `tests/unit/identity/domain/` con los *slices* reales del contexto `identity`:
     - `user/` → `auth_users/`
     - `client_registry/` → `clients/`
     - `tenant_policy/` → `tenants/`
     - `oauth2/` + `session/` → `oauth2_sessions/`
     - `crypto/` → `oidc_discovery/`
     - `security/` → `governance_security/`
     - Conservando `federation/`, `kyc/`, `passkeys/` y `exceptions/`.
   - Unificar las pruebas unitarias de la capa de interfaces en `tests/unit/interfaces/{http,web}/` (moviendo los 7 archivos de `tests/unit/identity/interfaces/` a `tests/unit/interfaces/http/`).

6. **Deduplicación en `tests/integration/` y Sufijo Uniforme `*.test.ts(x)` en `tests/e2e/`:**
   - Consolidar en `tests/unit/identity/infrastructure/` cualquier caso único de los 3 tests con mocks en memoria ubicados en `tests/integration/`:
     - `tests/integration/identity/infrastructure/federation/google_adapter.test.ts` → `tests/unit/identity/infrastructure/federation/google_oidc_adapter.test.ts`
     - `tests/integration/identity/infrastructure/federation/microsoft_entra_adapter.test.ts` → `tests/unit/identity/infrastructure/federation/microsoft_entra_adapter.test.ts`
     - `tests/integration/identity/security/tenant_aware_transaction_runner.test.ts` → `tests/unit/identity/infrastructure/database/tenant_aware_transaction_runner.test.ts`
   - Eliminar los 3 archivos duplicados y la carpeta `tests/integration/identity/infrastructure/`, manteniendo en `tests/integration/identity/` los 9 *slices* + `observability/` + `repositories/` + `security/`.
   - Renombrar los 9 archivos `tests/e2e/**/*.spec.ts(x)` a `*.test.ts(x)` y simplificar `testMatch` en `jest.config.js`.

---

## 📋 Estado de Ejecución

- [x] **Etapa 4.1 (`17196e5`) — Rama Git, Contenedor HTTP (`*.wiring.ts`) y Estructura/Nomenclatura Web (`<sujeto>.<rol>.ts` + `BoundedShell`):**
  - [x] Rama `refactor/v4-frontend-tests-alignment` creada desde `main`.
  - [x] `identity.wiring.ts` y `platform.wiring.ts` renombrados en `interfaces/http/container/`.
  - [x] `profile.cache.ts`, `api.client.ts`, `web_runtime.config.ts` y carpeta `shell/BoundedShell/` (`BoundedShell.tsx` + `index.ts`).
- [x] **Etapa 4.2 (`d2ce0d2`, `ee81efa`, `3a18a09`, `b559395`) — Extracción de SVGs (`M3Icons`) y Cobertura 100% de Storybook (12 `*.stories.tsx`):**
  - [x] `design-system/components/M3Icons/` creado con los 14 SVGs extraídos (`0` etiquetas `<svg>` fuera de `M3Icons.tsx`).
  - [x] 12 nuevas `*.stories.tsx` creadas (26/26 componentes y vistas web con cobertura Storybook al 100%).
- [x] **Etapa 4.3 (`e0ec6d6`, `0ec1a47`, `fa5837e`) — Alineación de `tests/unit/`, Deduplicación de `tests/integration/` y Sufijo `*.test.ts(x)` en `tests/e2e/`:**
  - [x] `tests/unit/identity/domain/` alineado a los *slices* reales y `tests/unit/interfaces/{http,web}/` unificado.
  - [x] Casos únicos consolidados en `tests/unit/identity/infrastructure/federation/` y 3 archivos duplicados con mocks eliminados de `tests/integration/`.
  - [x] 9 archivos de `tests/e2e/` renombrados de `*.spec.ts(x)` a `*.test.ts(x)` y `testMatch` simplificado en `jest.config.js`.
- [x] **Etapa 4.4 — Sincronización de `.agent/TREE.txt`, Eliminación de `REVIEW_V4.md`, Cierre de `ROADMAP_V4.md` y Gate Final Completo.**
