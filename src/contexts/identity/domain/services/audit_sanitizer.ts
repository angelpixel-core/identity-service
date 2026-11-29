/**
 * Domain Service: AuditSanitizer
 * Ofuscación profunda y sanitización recursiva de datos confidenciales y secretos.
 * Cumplimiento normativo: PCI-DSS v4.0 (Req 3.4 & 10.5) y SOC 2 Type II (CC7.2).
 */

const BENIGN_EXCLUSIONS = [
  /status[_-]?code/i,
  /zip[_-]?code/i,
  /country[_-]?code/i,
  /token[_-]?type/i,
  /token[_-]?tenant/i,
];

const SENSITIVE_KEY_PATTERNS: RegExp[] = [
  /pass(?:word)?/i,
  /secret/i,
  /(?:^|[a-z0-9_-])(?:access[_-]?|refresh[_-]?|id[_-]?|session[_-]?|auth[_-]?|secret[_-]?)?tokens?(?:[_-]?(?:value|secret|hash))?$/i,
  /(?:^|_|-|auth(?:orization)?)code/i, // 'code', 'auth_code', 'authorizationCode'
  /private[_-]?key/i,
  /secret[_-]?key/i,
  /api[_-]?key/i,
  /(?:^|_|-)pan(?:$|_|-)/i,
  /card[_-]?number/i,
  /cvv|cvc/i,
  /pin/i,
  /ssn/i,
];

// Heurísticas de regex para patrones embebidos en texto plano
const JWT_REGEX = /(?:Bearer\s+)?eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g;
const PEM_PRIVATE_KEY_REGEX = /-----BEGIN[ A-Z0-9_-]*PRIVATE KEY-----[\s\S]*?-----END[ A-Z0-9_-]*PRIVATE KEY-----/g;
const PAN_REGEX = /\b(?:\d{4}[ -]?){3}\d{4}\b|\b\d{15,16}\b/g;
const KV_SECRET_REGEX = /((?:password|pass|secret|token|client_secret|api_key|private_key)\s*[:=]\s*)([^\s&,;]+)/gi;

export const REDACTED_VALUE = '[REDACTED]';

/**
 * Determina si el nombre de una clave corresponde a un dato confidencial.
 */
export function isSensitiveKey(key: string): boolean {
  if (BENIGN_EXCLUSIONS.some((pattern) => pattern.test(key))) {
    return false;
  }
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

/**
 * Escanea una cadena de texto y reemplaza patrones sensibles (JWT, PEMs de claves privadas, PANs, credenciales en URLs/query).
 */
export function sanitizeString(value: string): string {
  let result = value;
  result = result.replace(PEM_PRIVATE_KEY_REGEX, REDACTED_VALUE);
  result = result.replace(JWT_REGEX, REDACTED_VALUE);
  result = result.replace(PAN_REGEX, REDACTED_VALUE);
  result = result.replace(KV_SECRET_REGEX, `$1${REDACTED_VALUE}`);
  return result;
}

function sanitizeErrorValue(value: Error): Record<string, unknown> {
  return {
    name: value.name,
    message: sanitizeString(value.message),
    stack: value.stack ? sanitizeString(value.stack) : undefined,
  };
}

function sanitizeObjectRecord(value: object, seen: WeakSet<object>): Record<string, unknown> {
  const sanitizedObj: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    sanitizedObj[k] = isSensitiveKey(k) ? REDACTED_VALUE : sanitizeAuditValue(v, seen);
  }
  return sanitizedObj;
}

function sanitizeComplexValue(value: object, seen: WeakSet<object>): unknown {
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) return sanitizeErrorValue(value);
  if (seen.has(value)) return '[CIRCULAR]';
  seen.add(value);
  return Array.isArray(value) ? value.map((item) => sanitizeAuditValue(item, seen)) : sanitizeObjectRecord(value, seen);
}

/**
 * Sanitiza recursivamente cualquier valor u objeto, protegiendo contra ciclos y preservando inmutabilidad.
 */
export function sanitizeAuditValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return sanitizeString(value);
  if (typeof value !== 'object') return value;
  return sanitizeComplexValue(value, seen);
}

/**
 * Sanitiza un diccionario de detalles de auditoría para su registro seguro.
 */
export function sanitizeAuditDetails(details?: Record<string, unknown>): Record<string, unknown> {
  if (!details || typeof details !== 'object') {
    return {};
  }
  return sanitizeAuditValue(details) as Record<string, unknown>;
}
