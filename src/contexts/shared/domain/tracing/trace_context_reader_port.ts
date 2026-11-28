/**
 * Snapshot inmutable y agnóstico a infraestructura del contexto de trazabilidad activo.
 */
export interface ActiveTraceContextSnapshot {
  readonly requestId: string;
  readonly correlationId: string;
  readonly traceId: string;
  readonly spanId: string;
  readonly traceparent: string;
}

/**
 * Puerto de lectura para consultar los metadatos W3C de traza y correlación
 * del contexto de ejecución actual sin acoplarse a AsyncLocalStorage.
 */
export interface TraceContextReaderPort {
  current(): ActiveTraceContextSnapshot | undefined;
}
