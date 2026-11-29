# Acceptance Tests (BDD)

Documentación viva: cada escenario `.feature` (Gherkin) vive junto a su implementación ejecutable `<feature>_steps.test.ts` (Jest + supertest), agrupado por slice de negocio. Jest los detecta con `**/tests/**/*.test.[tj]s?(x)` y `npm run test:acceptance` recorre este directorio de forma recursiva.

| Carpeta | Features |
|---|---|
| `auth_users/` | `user_registration`, `tenant_profile_read` |
| `clients/` | `client_registry_validation`, `client_lifecycle_and_rotation`, `client_tenant_bindings` |
| `oauth2_sessions/` | `oauth2_pkce_flow`, `refresh_token_rotation`, `client_credentials_grant` |
| `oidc_discovery/` | `oidc_discovery` |
| `federation/` | `external_oidc_connectors`, `federated_account_linking`, `generic_tenant_oidc_federation`, `per_tenant_federated_providers` |
| `passkeys/` | `webauthn_passkey_registration`, `webauthn_passkey_authentication` |
| `kyc/` | `kyc_verification_and_jwt_claims` |
| `tenants/` | `tenant_policy_management`, `public_auth_config_contract`, `dynamic_onboarding_validation` |
| `tenant_isolation/` | `tenant_rls_isolation`, `cross_tenant_zero_trust` (transversal) |
| `observability/` | `health_readiness_probes`, `opentelemetry_metrics`, `distributed_request_tracing` (transversal) |

Los steps importan con `'../../../interfaces/...'` y `'../../../src/...'`; mantén la profundidad `tests/acceptance/<grupo>/` al agregar nuevos casos.
