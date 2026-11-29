export interface GoldenSignalsSummary {
  readonly totalRequests: number;
  readonly errorRequests: number;
  readonly avgLatencyMs: string;
  readonly normalizedRoutesCount: number;
}

interface MetricAccumulator {
  requestsTotalSum: number;
  durationCountSum: number;
  durationSumTotal: number;
  errorSum: number;
  routes: Set<string>;
}

export function extractKeyMetrics(metricsText: string): readonly string[] {
  const nonComment = metricsText
    .split('\n')
    .filter((line) => line.trim().length > 0 && !line.startsWith('#'));
  const prioritized = nonComment.filter(
    (line) =>
      line.startsWith('http_requests_total') ||
      line.startsWith('http_request_duration_seconds_count') ||
      line.startsWith('http_request_duration_seconds_sum')
  );
  const rest = nonComment.filter((line) => !prioritized.includes(line));
  return [...prioritized, ...rest].slice(0, 12);
}

function parseMetricSample(raw: string): { line: string; val: number } | null {
  const line = raw.trim();
  if (!line || line.startsWith('#')) return null;
  const spaceIdx = line.lastIndexOf(' ');
  if (spaceIdx <= 0) return null;
  const val = parseFloat(line.slice(spaceIdx + 1));
  return Number.isFinite(val) ? { line, val } : null;
}

function accumulateMetricLine(raw: string, acc: MetricAccumulator): void {
  const sample = parseMetricSample(raw);
  if (!sample) return;
  const { line, val } = sample;

  const routeMatch = line.match(/route="([^"]+)"/);
  if (routeMatch?.[1]) acc.routes.add(routeMatch[1]);

  const isErrorStatus = Boolean(line.match(/status_code="([45]\d\d)"/));
  if (line.startsWith('http_requests_total')) {
    acc.requestsTotalSum += val;
    if (isErrorStatus) acc.errorSum += val;
  } else if (line.startsWith('http_request_duration_seconds_count')) {
    acc.durationCountSum += val;
    if (isErrorStatus) acc.errorSum += val;
  } else if (line.startsWith('http_request_duration_seconds_sum')) {
    acc.durationSumTotal += val;
  }
}

export function extractGoldenSignals(metricsText: string): GoldenSignalsSummary {
  const acc: MetricAccumulator = {
    requestsTotalSum: 0,
    durationCountSum: 0,
    durationSumTotal: 0,
    errorSum: 0,
    routes: new Set<string>(),
  };

  for (const raw of metricsText.split('\n')) {
    accumulateMetricLine(raw, acc);
  }

  const totalRequests = acc.requestsTotalSum > 0 ? acc.requestsTotalSum : acc.durationCountSum;
  const avgLatencyMs =
    acc.durationCountSum > 0
      ? `${((acc.durationSumTotal / acc.durationCountSum) * 1000).toFixed(2)} ms`
      : '—';

  return {
    totalRequests,
    errorRequests: acc.errorSum,
    avgLatencyMs,
    normalizedRoutesCount: acc.routes.size,
  };
}
