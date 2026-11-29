¡Excelente enfoque! Hacer un **refactor físico por capas/etapas progresivas** —sin apurar, auditando primero el árbol y el contenido real de cada archivo con tu agente antes de mover o renombrar nada— es exactamente lo que separa una base de código "terminada" de una base de código realmente mantenible, coherente y defensible en entrevistas técnicas o *code reviews*.

A continuación tenés una **auditoría física exhaustiva del árbol de `/identity-service**` (observaciones, antipatrones de estructura/nomenclatura/ubicación, redundancias y slices incompletos) seguida de una **estrategia multi-etapa de bajo nivel** pensada para ejecutar junto con tu agente.

---

## 1. Hallazgos y Antipatrones a Nivel Físico en `/identity-service`

### A. Raíz del Repositorio y Artefactos Generados / Secretos

* **Artefactos de build / estáticos versionados o visibles en el árbol:** `storybook-static/` (con chunks, fuentes y bundles generados) y `TREE.txt` aparecían inicialmente en la raíz. *(Resuelto: `storybook-static/` está ignorado en `.gitignore` y el árbol canónico único reside en [`.agent/TREE.txt`](../TREE.txt)).*
* **Certificados y llaves privadas locales dentro del repo:** En `deployments/tls/certs/` figuran `auth-ca.key`, `auth.angelpixel.local.key`, `*.crt`, etc. Aunque sean certificados de desarrollo local, tener `.key` en el árbol físico es un antipatrón clásico de seguridad/higiene de repo: conviene verificar que estén ignorados o generados por `generate-local-certs.sh` sin commitear claves privadas (ni siquiera locales).
* **Nomenclatura y ubicación de scripts operativos:** En `scripts/` conviven scripts de desarrollo/testing/showcase (`capture-showcase.ts`, `db-reset.ts`, `demo_m2m_client.ts`, `floci-proxy.mjs`, `tenant-rls.ts`, `deploy-helm-rollout.sh`, `test-cicd-pipeline.sh`, `test-helm-chart.sh`, `test-ingress-routing.sh`, `test-terraform-floci.sh`).
* Mezclar runners de pruebas de infra (`test-*.sh`), proxies locales (`floci-proxy.mjs`) y scripts de demo/captura (`capture-showcase.ts`, `demo_m2m_client.ts`) en un directorio plano diluye la intención.
* Además, existe `bin/identity` y `compose.yml` en la raíz: conviene revisar qué orquesta cada uno y cómo se alinean con los comandos estandarizados.

### B. Núcleo (`src/`) vs. Adaptadores (`interfaces/`) — Slice / Capas Desbalanceadas

* **`src/contexts/identity` y `src/contexts/shared`:** En el árbol mostrado aparecen como carpetas sin subdirectorios visibles (o vacías/mínimas en el snapshot), mientras que gran parte del código visible está en `interfaces/http/...` y `interfaces/web/client/...`.
* **Señal crítica:** Si el proyecto sigue Clean / Hexagonal / DDD, hay que auditar si la lógica de negocio, casos de uso, políticas, entidades y puertos viven realmente dentro de `src/contexts/...` o si se filtraron hacia `interfaces/http/rest/v1/...` (controllers/schemas) o `interfaces/web/client/...`.
* Donde no exista el *slice* completo (por ejemplo, un flujo HTTP con controller y tests de integración pero sin caso de uso/puerto/entidad claramente delimitados en `src/contexts/identity`), hay que decidir si se completa el *slice* o se documenta/simplifica explícitamente.

### C. `interfaces/http` — Agrupación y Nomenclatura

* **`interfaces/http/client/oauth2_m2m_client.ts`:** Tener un `client/` suelto dentro de `interfaces/http/` junto a `middlewares/`, `rest/` y `server.ts` es ambiguo: ¿es un adaptador HTTP saliente (*outbound client/adapter*) hacia otro servicio o un cliente M2M de prueba/consumo? Si es un adaptador de infraestructura/salida, su lugar natural suele ser en la capa de infraestructura/adaptadores de salida y no mezclado con el servidor HTTP entrante.
* **Inconsistencia en `interfaces/http/rest/v1/identity/`:**
* `controllers.ts` es plural y genérico frente a `audit_controller.ts`, `federation_controller.ts`, `kyc_controller.ts`, `passkey_controller.ts`, `tenant_federation_controller.ts`, `tenant_policy_controller.ts` y `user_controller.ts` (todos singulares con sufijo `_controller.ts`). Unificar `controllers.ts` al nombre específico de su dominio o recurso elimina ambigüedad.
* `tenant_federation_controller.ts` y `federation_controller.ts` están en el mismo directorio (`identity/`), mientras existe otro directorio hermano `federation/` (`federation_controller.ts`, `schemas.ts`). Revisar si hay solapamiento o responsabilidad duplicada entre `identity/*federation*` y `rest/v1/federation/`.

* **`schemas.ts` repetido en múltiples carpetas:** Aparecen `schemas.ts` en `federation/`, `identity/` y `oauth2/`. Aunque tengan sentido por contexto, conviene verificar que no haya esquemas duplicados o que se nombren/organicen de forma consistente (`*_schema.ts` o `schemas.ts` con criterio claro).

### D. `interfaces/web/client` — Anidación Profunda y Convenciones Mezcladas

* **Anidación excesiva y confusa en `contexts/auth/ui/`:** La ruta `interfaces/web/client/contexts/auth/ui/` contiene una subcarpeta `ui/` (`contexts/auth/ui/ui/...` — o así se lee en el árbol). Una doble `ui/ui` es un antipatrón físico claro de reubicación incompleta o error de estructura.
* **Asimetría entre `contexts/*`:**
* `contexts/identity/` tiene `data/` (`api.ts`, `queries.ts`) y `ui/components/`.
* `contexts/platform/` y `contexts/tenant/` tienen directamente `ui/` (sin `data/` visible ahí; ¿usan `shared/api_client.ts` o hooks/datos en otro lado?).
* `contexts/auth/` tiene `ui/` (con la `ui/` anidada).
* Estandarizar la anatomía interna de cada contexto frontend (por ejemplo: `ui/components/`, `ui/views/`, `data/` o `api/`) evita adivinar dónde vive cada cosa.

* **Mezcla de convenciones de nombres de archivos (`PascalCase` vs. `snake_case`):**
* Coexisten `KycVerificationPanel.tsx`, `PasskeysPanel.tsx`, `AuthPortalView.tsx` con `client_authorization_guard.tsx`, `login_form.tsx`, `register_form.tsx`, `user_profile_card.tsx` y sus `.stories.tsx`.
* Unificar a una sola convención por tipo de archivo (por ejemplo, `PascalCase.tsx` para componentes/vistas o `kebab-case`/`snake_case` consistente en todo el árbol) mejora mucho la legibilidad y los imports.

* **`shared/api_client.ts` vs. `identity/data/api.ts`:** Revisar si `shared/api_client.ts` es el cliente base HTTP y los demás consumen encima de él, o si hay duplicación de llamadas/tipos.

### E. `sdks/typescript` — Duplicación de Árbol de Recursos y Tipos

* Dentro de `sdks/typescript/src/` existen `resources/` (`auth_resource.ts`, `discovery_resource.ts`, `federation_resource.ts`, `oauth2_resource.ts`, `users_resource.ts`) y `types/` (`auth.ts`, `common.ts`, `discovery.ts`, `oauth2.ts`, `users.ts`).
* Es un buen diseño modular, pero conviene auditar:
* Que cada recurso tenga su par de tipos sin quedar huérfano o desalineado.
* Que el SDK no replique lógica de dominio que ya exista en `src/contexts/identity` ni duplique contratos HTTP sin una única fuente de verdad o tipo compartido.
* Que los múltiples `README.md` internos (`sdks/README.md`, `sdks/typescript/README.md`, `sdks/typescript/src/README.md`, `resources/README.md`, `types/README.md`, `tests/README.md`) aporten valor real y no estén desactualizados o vacíos.

### F. `tests/` — Solapamientos de Nomenclatura y Cobertura entre Niveles

* **Gran cantidad de pruebas `acceptance`, `e2e`, `integration` y `unit`:** El nivel de detalle de pruebas es muy alto, pero a nivel físico se observan señales de posible redundancia o desalineación de nombres:
* En `tests/integration/identity/interfaces/` hay archivos con prefijo `test_*.ts` (`test_auth_middleware` no está ahí, está en `unit/identity/interfaces/`, pero sí `test_client_authorization_middleware.ts`, `test_kyc_verification_api.ts`, etc.), mientras que en `tests/e2e/web/` usan `*.spec.tsx`.
* En `tests/integration/` aparecen dos carpetas `interfaces/` (`integration/identity/interfaces/` y `integration/interfaces/http/`) y dos `security/` (`integration/identity/security/` y `integration/security/`). Tener rutas casi idénticas en distintos niveles de anidación dificulta saber dónde agregar un test nuevo y puede ocultar tests duplicados.
* Contrastar la lista de `features/*.feature` en `acceptance/` con `integration/` y `e2e/` para detectar qué *slices* o flujos tienen cobertura completa y cuáles quedaron con huecos o pruebas huérfanas.

---

## 2. Cómo Enfocar el Refactor a Bajo Nivel (Estrategia en Etapas)

Para ir **de lo macro a lo atómico** sin perder el control ni romper comportamientos, el enfoque más limpio es combinar **dos ejes complementarios**:

1. **Eje Macro → Meso (por Capas y Dominios/Slices):**

* **Etapa 0 — Inventario y Auditoría (solo lectura, sin modificar código):** El agente inspecciona el contenido real de cada carpeta, detecta archivos muertos/duplicados, mapea qué *slices* están completos (`interfaces` → `application/use-cases` → `domain` → `infrastructure/persistence`) y cuáles están incompletos, y produce un mapa de hallazgos.
* **Etapa 1 — Higiene de Repo, Infraestructura y Scripts:** Limpieza de artefactos generados/claves locales, ordenamiento de `scripts/`, `deployments/` y puntos de entrada.
* **Etapa 2 — Fronteras Arquitectónicas y Completitud de Slices:** Alinear `src/contexts/...`, `interfaces/http/...` y `sdks/...`, completando o saneando los *slices* que quedaron a medias.
* **Etapa 3 — Frontend (`interfaces/web/client`) y Suite de `tests/`:** Corregir anidaciones (`ui/ui`), unificar convenciones de nombres, eliminar duplicaciones en `tests/` y alinear nombres de tests con los *slices* reales.

1. **Eje Micro → Atómico (dentro de cada Slice / Archivo):**
Una vez que la estructura y los nombres de carpetas/archivos estén limpios, bajar al nivel atómico **por *slice* / *feature* o por archivo** (por ejemplo: `identity/kyc`, `oauth2/token`, `federation`, `tenant`, `platform`):

* **A nivel de archivo:** Cohesión (una responsabilidad clara por archivo), tamaño, imports limpios/ordenados, eliminación de código muerto o *helpers* duplicados.
* **A nivel de símbolo / función / tipo (atómico):** Nombres precisos de funciones, tipos, interfaces, errores y constantes; separación entre validación/mapeo de transporte, reglas de dominio y acceso a datos; casos borde y manejo explícito de errores.

---

## 3. Propuesta de Sesión con el Agente (Paso a Paso)

Podés usar esta secuencia como guion de trabajo con el agente:

1. **Fase 1 — Diagnóstico sin mutaciones:** Pedirle al agente que lea los archivos clave de cada sección del árbol, confirme o corrija los hallazgos de esta auditoría (especialmente `src/contexts/...`, `interfaces/http/rest/v1/...`, `interfaces/web/client/...` y `tests/...`) y arme una **tabla de cambios propuestos** (origen → destino, motivo, riesgo).
2. **Fase 2 — Validación humana de los renombres y movimientos:** Revisar vos la tabla antes de mover archivos, para asegurar que los nombres coincidan con tus ADRs y estándares personales.
3. **Fase 3 — Ejecución por etapas pequeñas:** Aplicar primero higiene/infraestructura, luego *slices* de backend/SDK, luego frontend y tests, corriendo la suite de pruebas y linters/builds tras cada etapa.
4. **Fase 4 — Pase atómico por *slice*:** Tomar un *slice* o módulo a la vez y refinar nombres de funciones, tipos, errores y pequeños bloques internos.

---
