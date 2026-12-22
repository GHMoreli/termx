import type { RemoteMetrics } from '../../../shared/types';

function meterColorClass(percent: number): string {
  if (percent >= 90) return 'bg-status-err';
  if (percent >= 70) return 'bg-status-warn';
  return 'bg-status-ok';
}

function MeterBar({ label, percent, detail }: { label: string; percent: number; detail: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="flex items-center gap-2">
      <span className="w-9 text-[10px] font-medium text-fg-muted">{label}</span>
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-active">
        <div
          className={`h-full rounded-full transition-all duration-300 ${meterColorClass(clamped)}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="min-w-[54px] font-mono text-[10px] text-fg-primary tabular-nums">{detail}</span>
    </div>
  );
}

function NetSparkline({ history }: { history: RemoteMetrics[] }) {
  const points = history.slice(-20);
  if (points.length < 2) {
    return <span className="font-mono text-[10px] text-fg-muted">aguardando...</span>;
  }
  const width = 76;
  const height = 16;
  const maxVal = Math.max(1, ...points.map((p) => Math.max(p.netRxKbps, p.netTxKbps)));
  const buildPath = (getter: (p: RemoteMetrics) => number) =>
    points
      .map((p, idx) => {
        const x = (idx / (points.length - 1)) * width;
        const y = height - 2 - (getter(p) / maxVal) * (height - 4);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible"
      aria-label="Gráfico de tráfego de rede"
    >
      <polyline
        fill="none"
        stroke="var(--accent)"
        strokeWidth="1.5"
        strokeLinejoin="round"
        points={buildPath((p) => p.netRxKbps)}
      />
      <polyline
        fill="none"
        stroke="var(--status-ok)"
        strokeWidth="1.2"
        strokeLinejoin="round"
        points={buildPath((p) => p.netTxKbps)}
      />
    </svg>
  );
}

export function RemoteMetricsStrip({
  metrics,
  history
}: {
  metrics: RemoteMetrics;
  history: RemoteMetrics[];
}) {
  const ramPct = metrics.memTotalMb > 0 ? (metrics.memUsedMb / metrics.memTotalMb) * 100 : 0;
  const ramUsedGb = (metrics.memUsedMb / 1024).toFixed(1);
  const ramTotalGb = (metrics.memTotalMb / 1024).toFixed(1);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border-subtle bg-surface px-2.5 py-1 text-[10px] select-none">
      <div className="flex flex-wrap items-center gap-4">
        <span className="font-mono font-semibold text-fg-primary">{metrics.hostname}</span>
        <MeterBar label="CPU" percent={metrics.cpuPercent} detail={`${metrics.cpuPercent}%`} />
        <MeterBar label="RAM" percent={ramPct} detail={`${ramUsedGb}/${ramTotalGb}G`} />
        <MeterBar label="Disco" percent={metrics.diskPercent} detail={`${metrics.diskPercent}%`} />
      </div>

      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <NetSparkline history={history} />
          <span className="font-mono text-fg-secondary tabular-nums">
            <span className="text-accent-text">↓{metrics.netRxKbps}</span>{' '}
            <span className="text-status-ok">↑{metrics.netTxKbps}</span> KB/s
          </span>
        </div>
        {metrics.uptime && (
          <span className="hidden font-mono text-fg-muted lg:inline">{metrics.uptime}</span>
        )}
      </div>
    </div>
  );
}
