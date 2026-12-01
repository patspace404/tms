import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth/next";
import { Activity, Bot, Bug, CheckCircle2, Circle, FileText, Flag, Folder, PlayCircle, XCircle, Zap } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { dashboardCalendarDays, dashboardDateKey, openIssueStatusFilter } from "@/lib/dashboard-data";
import { initialsOf } from "@/lib/initials";
import { prisma } from "@/lib/prisma";
import { runStats } from "@/lib/run-stats";
import { ProjectDashboardFilters } from "./ProjectDashboardFilters";
import { ProjectReleaseReadiness } from "@/components/dashboards/ReleaseReadiness";
import { releaseDetails, releaseRuns } from "@/lib/release-readiness";
import { getProjectRole } from "@/lib/project-auth";

export const dynamic = "force-dynamic";

const nf = new Intl.NumberFormat("en-US");
const shortDate = new Intl.DateTimeFormat("en-GB", { month: "short", day: "numeric", timeZone: "Asia/Bangkok" });
const pct = (value: number) => `${Math.round(value)}%`;
const judgedStatuses = ["PASSED", "FAILED", "BLOCKED", "SKIPPED"];

function formatAge(date: Date) {
  const minutes = Math.max(1, Math.round((Date.now() - date.getTime()) / 60_000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
}

export default async function ProjectDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ timeframe?: string; milestone?: string; environment?: string }>;
}) {
  const [{ code }, filters, session] = await Promise.all([params, searchParams, getServerSession(authOptions)]);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId || !await getProjectRole(code, userId)) notFound();
  const requestedDays = Number(filters.timeframe);
  const timeframeDays = [7, 14, 30, 60, 90].includes(requestedDays) ? requestedDays : 30;
  const now = new Date();
  const dayDates = dashboardCalendarDays(now, timeframeDays);
  const windowStart = dayDates[0];

  const projectMeta = await prisma.project.findUnique({
    where: { code },
    select: {
      id: true,
      name: true,
      milestones: { orderBy: { dueDate: "asc" }, select: { id: true, title: true } },
      environments: { orderBy: { title: "asc" }, select: { id: true, title: true } },
      _count: { select: { suites: true, members: true } },
    },
  });
  if (!projectMeta) notFound();

  const milestoneOptions = projectMeta.milestones;
  const environmentOptions = projectMeta.environments;
  const selectedMilestone = milestoneOptions.find(({ id }) => id === filters.milestone)?.id ?? "";
  const selectedEnvironment = environmentOptions.find(({ id }) => id === filters.environment)?.id ?? "";
  const runScope = {
    projectId: projectMeta.id,
    ...(selectedMilestone ? { milestoneId: selectedMilestone } : {}),
    ...(selectedEnvironment ? { environmentId: selectedEnvironment } : {}),
  };
  const dateWindow = { gte: windowStart, lte: now };
  const openIssues = {
    projectId: projectMeta.id,
    ...openIssueStatusFilter,
  };
  const [catalog, recentRuns, activeRuns, periodRuns, periodResults, defectItems, defectCount, milestones, pending, releaseEntries] = await Promise.all([
    prisma.testCase.groupBy({
      by: ["automationStatus", "priority"],
      where: { projectId: projectMeta.id, deletedAt: null },
      _count: { _all: true },
    }),
    prisma.testRun.findMany({
      where: runScope,
      orderBy: { createdAt: "desc" },
      take: 4,
      select: { id: true, title: true, createdAt: true, environment: { select: { title: true } }, results: { select: { status: true } } },
    }),
    prisma.testRun.count({ where: { ...runScope, status: "ACTIVE" } }),
    prisma.testRun.groupBy({ by: ["status"], where: { ...runScope, createdAt: dateWindow }, _count: { _all: true } }),
    prisma.testRunResult.findMany({
      where: {
        testRun: runScope,
        OR: [
          { status: { notIn: ["IN_PROGRESS", "INVALID"] }, updatedAt: dateWindow },
          { status: { not: "IN_PROGRESS" }, executedAt: dateWindow, executedById: { not: null } },
        ],
      },
      select: {
        status: true,
        updatedAt: true,
        executedAt: true,
        executedById: true,
        executedBy: { select: { name: true, email: true } },
        testCase: { select: { deletedAt: true, suite: { select: { id: true, title: true } } } },
      },
    }),
    prisma.linkedIssue.findMany({
      where: openIssues,
      orderBy: { createdAt: "desc" },
      take: 4,
      select: { id: true, key: true, url: true, caseId: true, summary: true, severity: true },
    }),
    prisma.linkedIssue.count({ where: openIssues }),
    prisma.milestone.findMany({
      where: { projectId: projectMeta.id, ...(selectedMilestone ? { id: selectedMilestone } : {}) },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      take: 4,
      select: {
        id: true, title: true, dueDate: true, status: true,
        testRuns: {
          where: selectedEnvironment ? { environmentId: selectedEnvironment } : {},
          select: { results: { select: { status: true } } },
        },
      },
    }),
    userId
      ? prisma.testRunResult.findMany({
          where: { assigneeId: userId, status: "IN_PROGRESS", testRun: { ...runScope, status: "ACTIVE" }, testCase: { deletedAt: null } },
          select: { testRun: { select: { id: true, title: true } } },
        })
      : Promise.resolve([]),
    releaseRuns(runScope),
  ]);
  const release = releaseEntries[0];
  const releaseDetail = release ? await releaseDetails(release.run.id) : null;

  const totalCases = catalog.reduce((sum, group) => sum + group._count._all, 0);
  const automated = catalog.reduce((sum, group) => sum + (group.automationStatus === "AUTOMATED" ? group._count._all : 0), 0);
  const prioritized = catalog.reduce((sum, group) => sum + (group.priority === "NOT_SET" ? 0 : group._count._all), 0);
  const completedRuns = periodRuns.find((group) => group.status === "COMPLETED")?._count._all ?? 0;
  const abortedRuns = periodRuns.find((group) => group.status === "ABORTED")?._count._all ?? 0;
  const daily = new Map<string, { passed: number; total: number }>();
  const suites = new Map<string, { title: string; total: number; passed: number; href: string | null }>();
  const executions = new Map<string, { name: string; count: number }>();
  let judged = 0;
  let passed = 0;

  for (const result of periodResults) {
    if (result.executedById && result.executedBy && result.executedAt && result.executedAt >= windowStart && result.executedAt <= now) {
      const current = executions.get(result.executedById) ?? {
        name: result.executedBy.name || result.executedBy.email,
        count: 0,
      };
      current.count++;
      executions.set(result.executedById, current);
    }
    if (result.updatedAt < windowStart || result.updatedAt > now || !judgedStatuses.includes(result.status)) continue;
    const isPass = Number(result.status === "PASSED");
    passed += isPass;
    judged++;

    const date = dashboardDateKey(result.updatedAt);
    const day = daily.get(date) ?? { passed: 0, total: 0 };
    day.total++;
    day.passed += isPass;
    daily.set(date, day);

    if (result.testCase.deletedAt) continue;
    const suite = result.testCase.suite;
    const suiteId = suite?.id ?? "";
    const aggregate = suites.get(suiteId) ?? {
      title: suite?.title ?? "No suite",
      total: 0,
      passed: 0,
      href: suite ? `/projects/${code}/repository?suite=${encodeURIComponent(suite.id)}` : null,
    };
    aggregate.total++;
    aggregate.passed += isPass;
    suites.set(suiteId, aggregate);
  }

  const suitePassRates = [...suites.values()].sort((a, b) => b.total - a.total).slice(0, 5);
  const contributors = [...executions.entries()].sort(([, a], [, b]) => b.count - a.count).slice(0, 4);
  const maxContributorCount = contributors[0]?.[1].count ?? 1;

  const workByRun = new Map<string, { title: string; count: number }>();
  for (const { testRun } of pending) {
    const entry = workByRun.get(testRun.id) ?? { title: testRun.title, count: 0 };
    entry.count++;
    workByRun.set(testRun.id, entry);
  }
  const myWorkItems = [...workByRun.entries()].sort(([, a], [, b]) => b.count - a.count).slice(0, 4);

  const milestoneProgress = milestones.flatMap((milestone) => {
    const stats = runStats(milestone.testRuns.flatMap((run) => run.results));
    if (!stats.total) return [];
    return [{
      id: milestone.id,
      title: milestone.title,
      due: milestone.dueDate ? `Due ${shortDate.format(milestone.dueDate)}` : "No due date",
      done: stats.decided,
      total: stats.total,
      pass: stats.judged ? pct(stats.passRate) : "—",
      active: milestone.status !== "COMPLETED",
    }];
  });

  const trendChartPoints = dayDates.flatMap((day, index) => {
    const stats = daily.get(dashboardDateKey(day));
    if (!stats) return [];
    const rate = Math.round(stats.passed / stats.total * 100);
    return { date: shortDate.format(day), rate, x: 4 + index * 612 / (dayDates.length - 1), y: 130 - rate / 100 * 118 };
  });
  const trendLinePath = trendChartPoints.map((point, index) => `${index === 0 ? "M" : "L"}${point.x} ${point.y}`).join(" ");
  const firstTrendPoint = trendChartPoints[0];
  const lastTrendPoint = trendChartPoints.at(-1);
  const trendAreaPath = firstTrendPoint && lastTrendPoint
    ? `M${firstTrendPoint.x} 140 ${trendLinePath.replace(/^M/, "L")} L${lastTrendPoint.x} 140 Z`
    : "";

  return (
    <div className="min-h-full bg-[image:var(--accent-canvas)] text-[14px] leading-[1.45] text-text-main">
      {/* SCOPED PROJECT HEADER */}
      <header className="border-b border-border bg-surface">
        <div className="qm-content flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[13px] bg-primary text-[18px] font-bold text-primary-foreground shadow-sm">
            {code.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-[1_1_240px]">
            <div className="flex flex-wrap items-center gap-x-[10px] gap-y-[4px]">
              <span className="font-mono text-[12px] font-semibold text-text-faint">{code}</span>
              <h1 className="qm-page-title">{projectMeta.name}</h1>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-text-muted">
              <span className="flex items-center gap-[5px]">
                <FileText size={15} className="text-text-faint" />
                {nf.format(totalCases)} cases
              </span>
              <span className="flex items-center gap-[5px]">
                <Folder size={15} className="text-text-faint" />
                {projectMeta._count.suites} suites
              </span>
              <span className="flex items-center gap-[5px]">
                <Activity size={15} className="text-text-faint" />
                {projectMeta._count.members} members
              </span>
            </div>
          </div>
          <ProjectDashboardFilters
            projectCode={code}
            milestones={milestoneOptions}
            environments={environmentOptions}
            selectedMilestone={selectedMilestone}
            selectedEnvironment={selectedEnvironment}
            timeframe={timeframeDays}
          />
        </div>
      </header>

      <div className="qm-content">
        {release && releaseDetail ? (
          <ProjectReleaseReadiness run={release.run} counts={releaseDetail.counts} tasks={releaseDetail.tasks} />
        ) : (
          <section className="qm-card mb-4 p-4">
            <h2 className="font-semibold">Release readiness</h2>
            <p className="mt-1 text-[13px] text-text-muted">No active or completed run matches this milestone and environment.</p>
            <Link className="mt-2 inline-block text-[13px] font-semibold text-primary-text hover:underline" href={`/projects/${code}/runs`}>View test runs</Link>
          </section>
        )}
        <section className="mb-[14px] grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Project metrics">
          {[
            { label: "Pass rate", value: judged ? pct(passed / judged * 100) : "—", note: `${nf.format(judged)} judged results · last ${timeframeDays} days`, Icon: CheckCircle2, tone: "bg-success-soft text-success-foreground" },
            { label: "Test cases", value: nf.format(totalCases), note: `${nf.format(prioritized)} prioritized`, Icon: FileText, tone: "bg-primary-soft text-primary-text" },
            { label: "Automation", value: totalCases ? pct(automated / totalCases * 100) : "—", note: `${nf.format(automated)} automated`, Icon: Bot, tone: "bg-info-soft text-info-foreground" },
            { label: "Active runs", value: activeRuns, note: `${completedRuns} completed runs started in the last ${timeframeDays} days`, Icon: Zap, tone: "bg-skip-soft text-skip-foreground" },
          ].map(({ label, value, note, Icon, tone }) => (
            <article className="qm-card min-w-0 p-3 sm:p-4" key={label}>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className={`${tone} grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px]`}><Icon size={17} aria-hidden="true" /></span>
                <h2 className="text-[13px] font-semibold text-text-muted">{label}</h2>
              </div>
              <p className="mt-2 text-[30px] font-semibold leading-none tracking-[-0.035em] tabular-nums sm:text-[36px]">{value}</p>
              <p className="mt-1.5 text-[12px] text-text-faint">{note}</p>
            </article>
          ))}
        </section>

        {/* execution trend + run-status snapshot */}
        <div className="mb-[14px] grid gap-3 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="qm-card min-w-0 bg-[image:var(--accent-plot)] p-4">
            <div className="mb-[6px] flex items-center justify-between">
              <div className="text-[14.5px] font-semibold">Execution trend</div>
              <div className="flex items-center gap-[5px] text-[12px] text-text-muted">
                <span className="h-[9px] w-[9px] rounded-[3px] bg-[var(--chart-accent)]"></span>
                Pass rate
              </div>
            </div>
            {firstTrendPoint && lastTrendPoint ? (
              <>
            <svg viewBox="0 0 620 140" width="100%" height="150" preserveAspectRatio="none" className="block" role="img" aria-label="Daily pass rate for dates with execution results">
              <defs>
                <linearGradient id="potrend" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-accent)" stopOpacity="0.22"></stop>
                  <stop offset="100%" stopColor="var(--chart-accent)" stopOpacity="0"></stop>
                </linearGradient>
              </defs>
              <line x1="0" y1="35" x2="620" y2="35" stroke="var(--border)" strokeWidth="1" strokeDasharray="3 4"></line>
              <line x1="0" y1="88" x2="620" y2="88" stroke="var(--border)" strokeWidth="1" strokeDasharray="3 4"></line>
              <path d={trendAreaPath} fill="url(#potrend)"></path>
              <path d={trendLinePath} fill="none" stroke="var(--chart-accent)" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round"></path>
              {trendChartPoints.map((d, i) => (
                <circle key={i} cx={d.x} cy={d.y} r="2.6" fill="var(--surface)" stroke="var(--chart-accent)" strokeWidth="1.6">
                  <title>{`${d.date} · ${d.rate}%`}</title>
                </circle>
              ))}
            </svg>
                <div className="mt-1 flex justify-between gap-2 text-[12px] text-text-faint">
                  <span>{shortDate.format(windowStart)}</span>
                  <span>{shortDate.format(dayDates[dayDates.length - 1])}</span>
                </div>
              </>
            ) : <p className="qm-empty mt-3">No execution data in the last {timeframeDays} days.</p>}

          </div>

          <div className="qm-card min-w-0 p-4">
            <div className="mb-[13px] text-[14.5px] font-semibold">Run status</div>
            <div className="flex flex-col gap-[11px]">
              {[
                { label: "Active", sub: "in progress now", count: activeRuns, icon: PlayCircle, iconBg: "var(--primary-soft)", iconColor: "var(--primary-text)" },
                { label: "Completed", sub: `started in last ${timeframeDays} days`, count: completedRuns, icon: CheckCircle2, iconBg: "var(--success-soft)", iconColor: "var(--success)" },
                { label: "Aborted", sub: `started in last ${timeframeDays} days`, count: abortedRuns, icon: XCircle, iconBg: "var(--danger-soft)", iconColor: "var(--danger)" },
              ].map((r, i) => {
                const Icon = r.icon;
                return (
                  <div key={i} className="flex items-center gap-[11px] rounded-[10px] bg-surface-hover p-[11px_12px]">
                    <div className="flex h-[32px] w-[32px] items-center justify-center rounded-[8px]" style={{ background: r.iconBg, color: r.iconColor }}>
                      <Icon size={18} />
                    </div>
                    <div className="flex-1">
                      <div className="text-[13px] font-semibold">{r.label}</div>
                      <div className="text-[11px] text-text-faint">{r.sub}</div>
                    </div>
                    <div className="tabular-nums text-[20px] font-bold" style={{ color: r.iconColor }}>{r.count}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* milestone progress + coverage by suite */}
        <div className="mb-[14px] grid gap-3 md:grid-cols-2">
          <div className="qm-card min-w-0 p-4">
            <div className="mb-[14px] text-[14.5px] font-semibold">Milestone progress</div>
            <div className="flex flex-col gap-[15px]">
              {milestoneProgress.length ? milestoneProgress.map((m) => (
                <div key={m.id}>
                  <div className="mb-[7px] flex items-center gap-[8px]">
                    <Flag size={16} style={{ color: m.active ? "var(--primary-text)" : "var(--text-faint)" }} />
                    <span className="text-[13px] font-semibold">{m.title}</span>
                    <span className="text-[11px] text-text-faint">{m.due}</span>
                    <span className="ml-auto tabular-nums text-[11.5px] font-bold text-success">{m.pass} pass</span>
                  </div>
                  <div className="flex items-center gap-[9px]">
                    <div className="h-[8px] flex-1 overflow-hidden rounded-[4px] bg-surface-hover">
                      <div className="h-full" style={{ width: `${Math.round((m.done / m.total) * 100)}%`, background: m.active ? "var(--primary)" : "var(--success)" }}></div>
                    </div>
                    <span className="w-[74px] text-right tabular-nums text-[11.5px] font-semibold text-text-muted">{m.done}/{m.total} done</span>
                  </div>
                </div>
              )) : <div className="py-[18px] text-[12.5px] text-text-muted">No milestones with runs yet.</div>}
            </div>
          </div>

          <div className="qm-card min-w-0 p-4">
            <div className="mb-[14px] flex items-center justify-between">
              <div className="text-[14.5px] font-semibold">Pass rate by suite</div>
              <Link href={`/projects/${code}/repository`} className="text-[12px] font-semibold text-primary-text">Repository</Link>
            </div>
            <div className="flex flex-col gap-[13px]">
              {suitePassRates.length > 0
                ? suitePassRates.map((s, i) => {
                    const passRate = Math.round(s.passed / s.total * 100);
                    const color = passRate >= 85 ? "var(--success)" : passRate >= 70 ? "var(--warning)" : "var(--danger)";
                    return (
                      <div key={i} className="flex items-center gap-[10px] text-[12.5px]">
                        <Folder size={16} className="text-text-faint" />
                        <span className="min-w-0 flex-1 truncate">{s.href ? <Link href={s.href} className="hover:text-primary-text">{s.title}</Link> : s.title}</span>
                        <span className="tabular-nums text-[11px] text-text-faint">{nf.format(s.total)} results</span>
                        <div className="h-[6px] w-[92px] overflow-hidden rounded-[3px] bg-surface-hover">
                          <div className="h-full" style={{ width: `${passRate}%`, background: color }}></div>
                        </div>
                        <span className="w-[34px] text-right tabular-nums font-bold">{passRate}%</span>
                      </div>
                    );
                  })
                : <div className="py-[18px] text-[12.5px] text-text-muted">No judged suite results in this filter.</div>}
            </div>
          </div>
        </div>

        {/* recent runs + open defects */}
        <div className="mb-[14px] grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="overflow-hidden rounded-[12px] border border-border bg-surface shadow-sm">
            <div className="flex items-center justify-between p-[14px_16px]">
              <div className="text-[14.5px] font-semibold">Recent runs</div>
              <Link href={`/projects/${code}/runs`} className="text-[12px] font-semibold text-primary-text">Test Runs</Link>
            </div>
            <div className="grid grid-cols-[minmax(86px,1fr)_minmax(44px,80px)_minmax(60px,110px)_minmax(44px,70px)] gap-[10px] border-y border-border p-[7px_16px] text-[10px] font-semibold uppercase tracking-[0.05em] text-text-faint">
              <div>Run</div><div>Env</div><div>Result</div><div className="text-right">When</div>
            </div>
            {recentRuns.length > 0 ? recentRuns.map((run) => {
              const stats = runStats(run.results);
              const pass = stats.passRate;
              const passColor = pass >= 90 ? "var(--success)" : pass >= 75 ? "var(--warning)" : "var(--danger)";
              return (
                <div key={run.id} className="grid grid-cols-[minmax(86px,1fr)_minmax(44px,80px)_minmax(60px,110px)_minmax(44px,70px)] items-center gap-[10px] border-b border-border p-[11px_16px]">
                  <div className="min-w-0">
                    <Link href={`/projects/${code}/runs/${run.id}`} className="block truncate text-[12.5px] font-medium hover:text-primary-text">{run.title}</Link>
                    <div className="font-mono text-[10px] text-text-faint">{String(run.id).slice(0, 8)}</div>
                  </div>
                  <div className="text-[11.5px] text-text-muted">{run.environment?.title || "—"}</div>
                  <div className="flex items-center gap-[7px]">
                    {stats.judged ? <>
                      <div className="h-[5px] flex-1 overflow-hidden rounded-[3px] bg-surface-hover">
                        <div className="h-full" style={{ width: `${pass}%`, background: passColor }} />
                      </div>
                      <span className="text-[11px] font-bold" style={{ color: passColor }}>{pass}%</span>
                    </> : <span className="text-text-faint" aria-label="No judged results">—</span>}
                  </div>
                  <div className="text-right text-[11px] text-text-faint">{formatAge(run.createdAt)}</div>
                </div>
              );
            }) : <div className="p-[18px_16px] text-[12.5px] text-text-muted">No runs in this filter.</div>}
          </div>

          <div className="overflow-hidden rounded-[12px] border border-border bg-surface shadow-sm">
            <div className="flex items-center gap-[8px] border-b border-border p-[14px_16px]">
              <Bug size={18} className="text-warning" />
              <span className="text-[14.5px] font-semibold">Open defects</span>
              <span className="ml-auto rounded-full bg-warning-soft p-[1px_8px] text-[11px] font-bold text-warning">
                {defectCount}
              </span>
            </div>
            {defectItems.length === 0 && <p className="p-4 text-[12.5px] text-text-muted">No open defects.</p>}
            {defectItems.map((d) => {
              const href = /^https?:\/\//i.test(d.url) ? d.url : d.caseId ? `/projects/${code}/repository?case=${encodeURIComponent(d.caseId)}` : null;
              const pBg = d.severity === "P1" || d.severity === "CRITICAL" ? "var(--danger-soft)" : d.severity === "P2" || d.severity === "MEDIUM" ? "var(--warning-soft)" : "var(--surface-hover)";
              const pColor = d.severity === "P1" || d.severity === "CRITICAL" ? "var(--danger)" : d.severity === "P2" || d.severity === "MEDIUM" ? "var(--warning)" : "var(--text-faint)";
              return (
                <div key={d.id} className="flex items-center gap-[10px] border-b border-border p-[10px_16px]">
                  <span className="w-[52px] font-mono text-[10px] text-text-faint">{d.key}</span>
                  <div className="min-w-0 flex-1 truncate text-[12.5px] font-medium">{href ? <Link href={href} className="hover:text-primary-text">{d.summary}</Link> : d.summary}</div>
                  <span className="rounded-[6px] p-[1px_7px] text-[10px] font-bold" style={{ background: pBg, color: pColor }}>{d.severity}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* contributors + my work in this project */}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="qm-card min-w-0 p-4">
            <div className="mb-[13px] text-[14.5px] font-semibold">Contributors <span className="text-[12px] font-normal text-text-faint">· recorded executors</span></div>
            <div className="flex flex-col gap-[12px]">
              {contributors.length > 0 ? contributors.map(([id, c], i) => {
                const avs = [
                  ["var(--primary-soft)", "var(--primary-text)"],
                  ["var(--info-soft)", "var(--info)"],
                  ["var(--success-soft)", "var(--success)"],
                  ["var(--warning-soft)", "var(--warning)"],
                ];
                const avBg = avs[i % 4][0];
                const avColor = avs[i % 4][1];
                return (
                  <div key={id} className="flex items-center gap-[10px]">
                    <div className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full text-[10px] font-bold" style={{ background: avBg, color: avColor }}>
                      {initialsOf(c.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-medium">{c.name}</div>
                      <div className="mt-[5px] h-[4px] overflow-hidden rounded-[2px] bg-surface-hover">
                        <div className="h-full bg-primary" style={{ width: `${Math.round((c.count / maxContributorCount) * 100)}%` }}></div>
                      </div>
                    </div>
                    <span className="w-[40px] text-right tabular-nums text-[12px] font-bold">{c.count}</span>
                  </div>
                );
              }) : <div className="py-[18px] text-[12.5px] text-text-muted">No executions with a recorded tester in this filter.</div>}
            </div>
          </div>

          <div className="overflow-hidden rounded-[12px] border border-border bg-surface shadow-sm">
            <div className="flex items-center justify-between border-b border-border p-[14px_16px]">
              <div className="text-[14.5px] font-semibold">My work <span className="text-[12px] font-normal text-text-faint">· in {projectMeta.name}</span></div>
              <span className="rounded-full bg-primary-soft p-[2px_8px] text-[11px] font-bold text-primary-text">{nf.format(pending.length)}</span>
            </div>
            {myWorkItems.length ? myWorkItems.map(([runId, work]) => (
              <Link key={runId} href={`/projects/${code}/runs/${runId}`} className="flex items-center gap-2.5 border-b border-border p-[10px_16px] last:border-b-0 hover:bg-surface-hover">
                <Circle size={17} className="text-text-faint" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium">{work.title}</span>
                  <span className="text-[11px] text-text-faint">{nf.format(work.count)} assigned results left</span>
                </span>
              </Link>
            )) : <p className="p-[18px_16px] text-[12.5px] text-text-muted">No assigned active work in this project.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
