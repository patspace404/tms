import type { CSSProperties, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Activity, ChevronDown, CircleCheck, ListChecks } from "lucide-react";
import type { RunStats } from "@/lib/run-stats";
import styles from "../dashboard.module.css";

export const numberFormat = new Intl.NumberFormat("en-US");

export function PanelHeading({
  id,
  title,
  description,
  icon: Icon,
  aside,
}: {
  id: string;
  title: string;
  description?: string;
  icon: LucideIcon;
  aside?: ReactNode;
}) {
  return (
    <header className={styles.panelHeading}>
      <span className={styles.panelIcon}><Icon size={17} aria-hidden="true" /></span>
      <div className={styles.panelHeadingText}>
        <h2 id={id}>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {aside && <div className={styles.panelAside}>{aside}</div>}
    </header>
  );
}

export function DashboardEmpty({
  children,
  icon: Icon = ListChecks,
}: {
  children: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className={styles.empty}>
      <Icon size={18} aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

function point(index: number, count: number, width: number) {
  return 3 + index * (width - 6) / (count - 1);
}

export function MetricCard({
  label,
  icon: Icon,
  value,
  note,
  tone,
  series,
}: {
  label: string;
  icon: LucideIcon;
  value: string;
  note: string;
  tone: "passed" | "failed" | "blocked" | "pending";
  series?: number[];
}) {
  const width = 94;
  const height = 36;
  const low = series?.length ? Math.min(...series) : 0;
  const high = series?.length ? Math.max(...series) : 0;
  const points = series && series.length > 1
    ? series.map((rate, index) => [
        point(index, series.length, width),
        high === low ? height / 2 : 5 + (high - rate) * (height - 10) / (high - low),
      ])
    : [];
  const lastPoint = points.at(-1);

  return (
    <article className={styles.metric} data-tone={tone}>
      <div className={styles.metricHeading}>
        <span className={styles.metricIcon}><Icon size={19} aria-hidden="true" /></span>
        <h2>{label}</h2>
      </div>
      <p className={styles.metricValue}>{value}</p>
      <p className={styles.metricNote}>{note}</p>
      {lastPoint && (
        <svg className={styles.sparkline} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          <polygon points={`3,${height} ${points.join(" ")} ${width - 3},${height}`} />
          <polyline points={points.join(" ")} />
          <circle cx={lastPoint[0]} cy={lastPoint[1]} r="2.6" />
        </svg>
      )}
    </article>
  );
}

type TrendRun = { code: string; title: string; rate: number; when: Date };
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

export function TrendChart({ runs }: { runs: TrendRun[] }) {
  if (runs.length < 2) {
    return <DashboardEmpty icon={Activity}>At least two runs with judged results are needed to show a trend.</DashboardEmpty>;
  }

  const width = 720;
  const height = 166;
  const low = Math.min(40, Math.floor(Math.min(...runs.map((run) => run.rate)) / 10) * 10);
  const ticks = [100, Math.round((100 + low * 2) / 3), Math.round((200 + low) / 3), low]
    .sort((a, b) => b - a);
  const scaleY = (rate: number) => (100 - rate) / (100 - low) * height;
  const points = runs.map((run, index) => [point(index, runs.length, width), scaleY(run.rate)]);
  const labels = [...new Set([0, Math.floor((runs.length - 1) / 2), runs.length - 1])];

  return (
    <div className={styles.trend}>
      <figure className={styles.chart} aria-label={`Pass rate across ${runs.length} runs, oldest first`}>
        <div className={styles.plot}>
          {ticks.map((tick) => (
            <div className={styles.axisTick} key={tick} style={{ top: `${scaleY(tick) / height * 100}%` }}>
              <span>{tick}%</span>
            </div>
          ))}
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="dashboard-trend-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--d-chart)" stopOpacity=".24" />
                <stop offset="100%" stopColor="var(--d-chart)" stopOpacity=".015" />
              </linearGradient>
            </defs>
            <polygon points={`3,${height} ${points.join(" ")} ${width - 3},${height}`} fill="url(#dashboard-trend-fill)" />
            <polyline points={points.join(" ")} className={styles.trendLine} />
          </svg>
          {runs.map((run, index) => (
            <span
              key={index}
              className={styles.plotPoint}
              data-low={run.rate < 80 || undefined}
              style={{ left: `${points[index][0] / width * 100}%`, top: `${points[index][1] / height * 100}%` }}
              title={`${run.code} · ${run.title} · ${run.rate}%`}
              aria-hidden="true"
            />
          ))}
        </div>
        <div className={styles.dateAxis} aria-hidden="true">
          {labels.map((index) => <span key={index}>{shortDate.format(runs[index].when)}</span>)}
        </div>
      </figure>
      <div className={styles.chartFoot}>
        <span><i className={styles.lowDot} /> Below 80%</span>
        <details className={styles.chartData}>
          <summary>View run data <ChevronDown size={14} aria-hidden="true" /></summary>
          <div className={styles.tableScroll}>
            <table className={styles.runDataTable}>
              <caption className="sr-only">Pass rate per run</caption>
              <thead><tr><th scope="col">Date</th><th scope="col">Project</th><th scope="col">Run</th><th scope="col">Pass rate</th></tr></thead>
              <tbody>
                {runs.map((run, index) => (
                  <tr key={index}>
                    <td>{shortDate.format(run.when)}</td><td>{run.code}</td><td>{run.title}</td><td>{run.rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </div>
  );
}

const outcomes = [
  { key: "passed", label: "Passed" },
  { key: "failed", label: "Failed" },
  { key: "blocked", label: "Blocked" },
  { key: "skipped", label: "Skipped" },
  { key: "invalid", label: "Invalid" },
  { key: "untested", label: "Not executed" },
] as const;

export function ExecutionBreakdown({ stats }: { stats: RunStats }) {
  if (!stats.total) return <DashboardEmpty>No execution results in recent runs.</DashboardEmpty>;

  let offset = 0;
  const segments: string[] = [];
  for (const { key } of outcomes) {
    if (!stats[key]) continue;
    const start = offset;
    offset += stats[key] / stats.total * 100;
    segments.push(`var(--outcome-${key}) ${start}% ${offset}%`);
  }

  return (
    <div className={styles.execution}>
      <div className={styles.outcomes}>
        <div className={styles.donut} style={{ "--distribution": `conic-gradient(${segments.join(", ")})` } as CSSProperties}>
          <div className={styles.donutCenter}>
            <strong>{numberFormat.format(stats.total)}</strong>
            <span>results</span>
          </div>
        </div>
        <dl className={styles.outcomeList}>
          {outcomes.map(({ key, label }) => (
            <div key={key}>
              <dt><i style={{ background: `var(--outcome-${key})` }} />{label}</dt>
              <dd>{numberFormat.format(stats[key])}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.executionProgress}>
        <div><span><CircleCheck size={15} aria-hidden="true" /> Execution progress</span><strong>{stats.completionPercent}%</strong></div>
        <progress max={stats.total} value={stats.decided} aria-label="Execution progress" />
      </div>
    </div>
  );
}
