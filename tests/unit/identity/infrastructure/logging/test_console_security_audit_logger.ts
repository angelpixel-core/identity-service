import { Writable } from 'stream';
import { ConsoleSecurityAuditLogger } from '../../../../../src/contexts/identity/infrastructure/logging/console_security_audit_logger';
import { SecurityAuditEvent } from '../../../../../src/contexts/identity/application/ports/security/audit_logger_port';

class MockWritableStream extends Writable {
  public readonly lines: string[] = [];

  _write(chunk: any, _encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    this.lines.push(chunk.toString());
    callback();
  }
}

describe('Infrastructure Adapter: ConsoleSecurityAuditLogger (12-Factor stdout NDJSON)', () => {
  let mockStream: MockWritableStream;
  let logger: ConsoleSecurityAuditLogger;

  beforeEach(() => {
    mockStream = new MockWritableStream();
    logger = new ConsoleSecurityAuditLogger({ outputStream: mockStream });
  });

  it('should emit a valid single-line NDJSON terminated with newline', async () => {
    const event: SecurityAuditEvent = {
      eventType: 'AUTH_LOGIN_SUCCESS',
      timestamp: new Date('2026-11-16T15:00:00.000Z'),
      tenantId: 'alpha-corp',
      actor: {
        userId: 'usr_123',
        type: 'USER',
        ip: '10.244.0.5',
      },
      trace: {
        requestId: 'req_xyz789',
        correlationId: 'corr_abc456',
      },
      action: 'oauth2_token_issued',
      status: 'SUCCESS',
      details: { grantType: 'authorization_code' },
    };

    await logger.logEvent(event);

    expect(mockStream.lines).toHaveLength(1);
    const line = mockStream.lines[0]!;
    expect(line.endsWith('\n')).toBe(true);

    const stripped = line.trimEnd();
    expect(stripped).not.toContain('\n');
    expect(stripped).not.toContain('\r');

    const parsed = JSON.parse(stripped);
    expect(parsed).toEqual({
      timestamp: '2026-11-16T15:00:00.000Z',
      logType: 'SECURITY_AUDIT',
      eventType: 'AUTH_LOGIN_SUCCESS',
      severity: 'INFO',
      tenantId: 'alpha-corp',
      actor: {
        userId: 'usr_123',
        type: 'USER',
        ip: '10.244.0.5',
      },
      trace: {
        requestId: 'req_xyz789',
        correlationId: 'corr_abc456',
      },
      compliance: {
        pciRequirement: '10.2.1',
        soc2Criteria: 'CC7.2',
        retentionCategory: 'AUDIT_IMMUTABLE',
      },
      action: 'oauth2_token_issued',
      status: 'SUCCESS',
      details: { grantType: 'authorization_code' },
    });
  });

  it('should sanitize sensitive credentials and patterns in the emitted NDJSON output', async () => {
    const event: SecurityAuditEvent = {
      eventType: 'client_authentication_failed',
      clientId: 'suspicious-client',
      timestamp: new Date('2026-11-16T15:05:00.000Z'),
      metadata: {
        password: 'PlainTextSecretPassword!',
        clientSecret: 'secret_live_key',
        embeddedToken: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.t-IDcSemACt8x4iTMCda8Yhe3iZaWbvV5XKSTbuAn0M',
      },
    };

    await logger.logEvent(event);

    expect(mockStream.lines).toHaveLength(1);
    const line = mockStream.lines[0]!;
    expect(line).not.toContain('PlainTextSecretPassword!');
    expect(line).not.toContain('secret_live_key');
    expect(line).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');

    const parsed = JSON.parse(line.trimEnd());
    expect(parsed.eventType).toBe('AUTH_LOGIN_FAILURE');
    expect(parsed.severity).toBe('WARN');
    expect(parsed.status).toBe('FAILURE');
    expect(parsed.details.password).toBe('[REDACTED]');
    expect(parsed.details.clientSecret).toBe('[REDACTED]');
    expect(parsed.details.embeddedToken).toBe('[REDACTED]');
  });

  it('should format legacy events with cross-tenant alerts properly', async () => {
    const event: SecurityAuditEvent = {
      eventType: 'cross_tenant_violation',
      clientId: 'client-org-1',
      timestamp: new Date('2026-11-16T15:10:00.000Z'),
      ip: '192.168.1.50',
      reason: 'Tenant mismatch detected',
    };

    await logger.logEvent(event);

    expect(mockStream.lines).toHaveLength(1);
    const parsed = JSON.parse(mockStream.lines[0]!.trimEnd());
    expect(parsed.eventType).toBe('CROSS_TENANT_VIOLATION');
    expect(parsed.severity).toBe('ALERT');
    expect(parsed.status).toBe('DENIED');
    expect(parsed.compliance.pciRequirement).toBe('10.2.5');
    expect(parsed.compliance.soc2Criteria).toBe('CC7.2');
    expect(parsed.compliance.retentionCategory).toBe('AUDIT_IMMUTABLE');
  });

  it('should use process.stdout when instantiated without custom stream', () => {
    const defaultLogger = new ConsoleSecurityAuditLogger();
    expect((defaultLogger as any).outputStream).toBe(process.stdout);
  });

  it('should be fail-safe: handle write stream errors gracefully without throwing', async () => {
    const faultyStream = new Writable({
      write(_chunk, _encoding, callback) {
        callback(new Error('EPIPE: broken pipe'));
      },
    });

    const errorStream = new MockWritableStream();
    const failures: string[] = [];
    const faultyLogger = new ConsoleSecurityAuditLogger({
      outputStream: faultyStream,
      errorStream,
      onError: (ctx) => failures.push(ctx.stage),
    });

    const event: SecurityAuditEvent = {
      eventType: 'AUTH_LOGIN_SUCCESS',
      tenantId: 'tenant-1',
      timestamp: new Date(),
    };

    await expect(faultyLogger.logEvent(event)).resolves.not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(failures).toContain('write');
    expect(errorStream.lines.length).toBeGreaterThanOrEqual(1);
    const diagnostics = errorStream.lines.map((line) => JSON.parse(line.trimEnd()));
    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          logType: 'AUDIT_LOGGER_DIAGNOSTIC',
          stage: 'write',
          eventType: 'AUTH_LOGIN_SUCCESS',
          tenantId: 'tenant-1',
          message: 'EPIPE: broken pipe',
        }),
      ])
    );
  });

  it('should gracefully serialize BigInt values via fallback replacer without losing the audit line', async () => {
    const errorStream = new MockWritableStream();
    const stages: string[] = [];
    const safeLogger = new ConsoleSecurityAuditLogger({
      outputStream: mockStream,
      errorStream,
      onError: (ctx) => stages.push(ctx.stage),
    });

    const circularDetails: Record<string, unknown> = { count: BigInt(42) };
    circularDetails.self = circularDetails;

    await expect(
      safeLogger.logEvent({
        eventType: 'TOKEN_ISSUED',
        tenantId: 'tenant-big',
        timestamp: new Date('2026-11-16T15:15:00.000Z'),
        details: circularDetails,
      })
    ).resolves.not.toThrow();

    expect(stages).toEqual(['serialize']);
    expect(mockStream.lines).toHaveLength(1);
    const parsed = JSON.parse(mockStream.lines[0]!.trimEnd());
    expect(parsed.eventType).toBe('TOKEN_ISSUED');
    expect(parsed.details.count).toBe('42');
    expect(parsed.details.self).toEqual({ count: '42', self: '[CIRCULAR]' });
  });

  it('should emit a degraded fallback audit line when a custom toJSON throws during serialization', async () => {
    const errorStream = new MockWritableStream();
    const stages: string[] = [];
    const loggerWithErrorCapture = new ConsoleSecurityAuditLogger({
      outputStream: mockStream,
      errorStream,
      onError: (ctx) => stages.push(ctx.stage),
    });

    await expect(
      loggerWithErrorCapture.logEvent({
        eventType: 'SECRET_ROTATION_SUCCESS',
        tenantId: 'tenant-broken-json',
        timestamp: new Date('2026-11-16T15:18:00.000Z'),
        details: {
          broken: {
            toJSON() {
              throw new Error('broken toJSON serializer');
            },
          },
        },
      })
    ).resolves.not.toThrow();

    expect(stages).toEqual(['serialize', 'serialize']);
    expect(mockStream.lines).toHaveLength(1);
    const degraded = JSON.parse(mockStream.lines[0]!.trimEnd());
    expect(degraded).toMatchObject({
      logType: 'SECURITY_AUDIT',
      eventType: 'SECRET_ROTATION_SUCCESS',
      severity: 'ALERT',
      tenantId: 'tenant-broken-json',
      action: 'audit_fallback_emitted',
      status: 'FAILURE',
      details: { fallbackReason: 'broken toJSON serializer' },
    });
  });

  it('should emit a degraded fallback audit line when traceContextReader throws during event build', async () => {
    const errorStream = new MockWritableStream();
    const stages: string[] = [];
    const faultyBuildLogger = new ConsoleSecurityAuditLogger({
      outputStream: mockStream,
      errorStream,
      traceContextReader: {
        current: () => {
          throw new Error('trace context reader failure');
        },
      },
      onError: (ctx) => stages.push(ctx.stage),
    });

    await expect(
      faultyBuildLogger.logEvent({
        eventType: 'AUTH_LOGIN_FAILURE',
        tenantId: 'tenant-build-fail',
        timestamp: new Date('invalid-date'),
      })
    ).resolves.not.toThrow();

    expect(stages).toEqual(['build']);
    expect(mockStream.lines).toHaveLength(1);
    const degraded = JSON.parse(mockStream.lines[0]!.trimEnd());
    expect(degraded).toMatchObject({
      eventType: 'AUTH_LOGIN_FAILURE',
      severity: 'ALERT',
      action: 'audit_fallback_emitted',
      details: { fallbackReason: 'trace context reader failure' },
    });
    expect(Number.isNaN(Date.parse(degraded.timestamp))).toBe(false);
  });

  it('should isolate failing SSE listeners so healthy listeners and stdout still receive the event', async () => {
    const errorStream = new MockWritableStream();
    const stages: string[] = [];
    const sseLogger = new ConsoleSecurityAuditLogger({
      outputStream: mockStream,
      errorStream,
      onError: (ctx) => stages.push(ctx.stage),
    });

    const received: string[] = [];
    sseLogger.subscribe(() => {
      throw new Error('SSE client disconnected');
    });
    sseLogger.subscribe((ev) => {
      received.push(ev.eventType);
    });

    await expect(
      sseLogger.logEvent({
        eventType: 'AUTH_LOGIN_SUCCESS',
        timestamp: new Date('2026-11-16T15:20:00.000Z'),
      })
    ).resolves.not.toThrow();

    expect(received).toEqual(['AUTH_LOGIN_SUCCESS']);
    expect(mockStream.lines).toHaveLength(1);
    expect(stages).toEqual(['listener']);
  });
});
