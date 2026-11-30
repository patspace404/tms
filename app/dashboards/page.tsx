import React from "react";
import Link from "next/link";
import { Inter } from "next/font/google";
import { getServerSession } from "next-auth/next";
import {
  Activity,
  ArrowUp,
  Bot,
  Bug,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronsUp,
  Circle,
  GripHorizontal,
  MinusCircle,
  Moon,
  PlayCircle,
  Rocket,
  TrendingDown,
  Workflow,
  XCircle,
  Zap,
} from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DashboardFilters } from "./DashboardFilters";
import { runStats } from "@/lib/run-stats";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export const dynamic = "force-dynamic";

/**
 * Pass rate run by run, for the project with the most history.
 *
 * A run's rate only means something next to the runs around it: 84% is fine
 * after 79% and alarming after 98%. The runs that fell below 80 are drawn
 * larger and in the danger hue so the dips are findable without reading the
 * axis.
 */
function TrendChart({ runs }: { runs: Array<{ code: string; title: string; rate: number; when: Date }> }) {
  if (runs.length < 2) {
    return (
      <div className="px-[16px] py-[46px] text-center text-[13.5px]" style={{ color: "var(--d-fg-3)" }}>
        Not enough completed runs to draw a trend yet.
      </div>
    );
  }
  const W = 820, H = 180, PL = 34, PR = 10, PT = 12, PB = 22;
  const lo = Math.min(40, Math.floor(Math.min(...runs.map((r) => r.rate)) / 10) * 10);
  const hi = 100;
  const x = (i: number) => PL + ((W - PL - PR) * i) / (runs.length - 1);
  const y = (v: number) => PT + ((H - PT - PB) * (hi - v)) / (hi - lo);
  const pts = runs.map((r, i) => [x(i), y(r.rate)] as const);
  const line = pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" ");
  const area = `M${pts[0][0].toFixed(1)},${H - PB} ` +
    pts.map(([a, b]) => `L${a.toFixed(1)},${b.toFixed(1)}`).join(" ") +
    ` L${pts[pts.length - 1][0].toFixed(1)},${H - PB} Z`;
  const ticks = [lo, Math.round((lo + hi) / 2), hi];
  const labelAt = [0, Math.floor(runs.length / 2), runs.length - 1];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img"
         aria-label={`Pass rate across ${runs.length} runs`}>
      <defs>
        <linearGradient id="qm-trend" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--d-accent)" stopOpacity=".42" />
          <stop offset="100%" stopColor="var(--d-accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={PL} y1={y(v)} x2={W - PR} y2={y(v)} stroke="var(--d-line-soft)" strokeWidth="1" />
          <text x={PL - 8} y={y(v) + 4} textAnchor="end" fontSize="11.5" fontWeight="500" fill="var(--d-fg-3)">{v}</text>
        </g>
      ))}
      <path d={area} fill="url(#qm-trend)" />
      <polyline points={line} fill="none" stroke="var(--d-accent)" strokeWidth="1.8" strokeLinejoin="round" />
      {runs.map((r, i) => (
        <circle key={i} cx={x(i)} cy={y(r.rate)} r={r.rate < 80 ? 4.6 : 2.8}
                fill={r.rate < 80 ? "var(--d-bad)" : "var(--d-accent)"}>
          <title>{`${r.code} · ${r.title} — ${r.rate}%`}</title>
        </circle>
      ))}
      {labelAt.map((i) => (
        <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="11.5" fontWeight="500" fill="var(--d-fg-3)">
          {runs[i].when.toLocaleDateString(undefined, { day: "numeric", month: "short" })}
        </text>
      ))}
    </svg>
  );
}



type ProjectRow = {
  rank: number;
  code: string;
  name: string;
  abbr: string;
  cases: number;
  suites: number;
  health: number;
  healthBg: string;
  healthColor: string;
  auto: number;
  autow: string;
  activeRuns: number;
  totalRuns: number;
  lastActivity: string;
  actDot: string;
  spark: string;
  sparkColor: string;
  iconBg: string;
  iconColor: string;
};

type HeatRow = {
  name: string;
  cells: Array<{ rate: number | null; varRef: string }>;
};

type RiskItem = {
  proj: string;
  title: string;
  metric: string;
  metricColor: string;
  projBg: string;
  projColor: string;
  href: string;
};

type WorkItem = {
  title: string;
  proj: string;
  href: string;
  statusIcon: React.ComponentType<{ size?: number; style?: React.CSSProperties }>;
  statusColor: string;
  priIcon: React.ComponentType<{ size?: number; style?: React.CSSProperties }>;
  priColor: string;
};

type ActivityItem = {
  who: string;
  action: string;
  proj: string;
  when: string;
  icon: React.ComponentType<{ size?: number }>;
  iconBg: string;
  iconColor: string;
};

type ScheduleItem = {
  name: string;
  proj: string;
  cron: string;
  when: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
};

const nf = new Intl.NumberFormat("en-US");

const sparkFn = (values: number[]) => {
  const safe = values.length > 1 ? values : [values[0] || 0, values[0] || 0];
  const width = 78;
  const height = 26;
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const spread = max - min || 1;
  return safe
    .map((value, index) => {
      const x = (index * (width / (safe.length - 1))).toFixed(1);
      const y = (height - 2 - ((value - min) / spread) * (height - 4)).toFixed(1);
      return `${x},${y}`;
    })
    .join(" ");
};

const formatPct = (value: number) => `${Math.round(value)}%`;
const formatDelta = (value: number, unit = "") => `${value >= 0 ? "+" : ""}${unit === "pts" ? value.toFixed(1) : Math.round(value)}${unit ? ` ${unit}` : ""}`;
const dateKey = (date: Date) => date.toISOString().slice(0, 10);
const daysAgo = (days: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return d;
};
const formatAge = (date?: Date | null) => {
  if (!date) return "No activity";
  const diff = Date.now() - date.getTime();
  const minutes = Math.max(1, Math.round(diff / 60000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
};

const healthTone = (h: number) =>
  h >= 90
    ? ["var(--success-soft)", "var(--success)"]
    : h >= 75
      ? ["var(--warning-soft)", "var(--warning)"]
      : ["var(--danger-soft)", "var(--danger)"];

const projectBadgeTone = (code: string): [string, string] => {
  const tones: Array<[string, string]> = [
    ["var(--primary-soft)", "var(--primary-text)"],
    ["var(--info-soft)", "var(--info)"],
    ["var(--success-soft)", "var(--success)"],
    ["var(--warning-soft)", "var(--warning)"],
    ["var(--bg-surface-hover)", "var(--text-muted)"],
  ];
  const index = code.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0) % tones.length;
  return tones[index];
};

const heatColor = (rate: number | null) => {
  if (rate === null) return "var(--bg-surface-hover)";
  if (rate < 65) return "var(--heat-0)";
  if (rate < 80) return "var(--heat-1)";
  if (rate < 90) return "var(--heat-2)";
  if (rate < 97) return "var(--heat-3)";
  return "var(--heat-4)";
};

const statusMeta = (status: string) => {
  if (status === "FAILED") return { icon: XCircle, color: "var(--danger)" };
  if (status === "BLOCKED") return { icon: MinusCircle, color: "var(--warning)" };
  if (status === "PASSED") return { icon: CheckCircle2, color: "var(--success)" };
  return { icon: Circle, color: "var(--skip)" };
};

const priorityMeta = (priority?: string | null) => {
  if (priority === "HIGH") return { icon: ChevronsUp, color: "var(--danger)" };
  if (priority === "MEDIUM") return { icon: GripHorizontal, color: "var(--warning)" };
  return { icon: ChevronDown, color: "var(--text-faint)" };
};

const scheduleIcon = (cron: string) => {
  if (/deploy/i.test(cron)) return Rocket;
  if (/^0 2 /.test(cron)) return Moon;
  if (/\*/.test(cron)) return Zap;
  return CalendarDays;
};

export default async function GlobalDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string; timeframe?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const timeframe = [7, 14, 30, 60, 90].includes(Number(resolvedSearchParams.timeframe))
    ? Number(resolvedSearchParams.timeframe)
    : 30;
  const now = new Date();
  const currentStart = daysAgo(timeframe);
  const previousStart = daysAgo(timeframe * 2);

  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id as string | undefined;
  const allProjectsForFilter = await prisma.project.findMany({
    where: { isArchived: false },
    orderBy: { name: "asc" },
    select: { code: true, name: true },
  });
  const selectedProject = allProjectsForFilter.some((project) => project.code === resolvedSearchParams.project)
    ? resolvedSearchParams.project || ""
    : "";
  const selectedProjectWhere = selectedProject ? { code: selectedProject } : {};
  const resultProjectWhere = selectedProject ? { testRun: { project: { code: selectedProject } } } : {};
  const runProjectWhere = selectedProject ? { project: { code: selectedProject } } : {};
  const issueProjectWhere = selectedProject ? { project: { code: selectedProject } } : {};
  const auditProjectWhere = selectedProject ? { project: { code: selectedProject } } : {};
  const scheduleProjectWhere = selectedProject ? { project: { code: selectedProject } } : {};

  const [projectData, currentResults, previousResults, pendingCaseRows, currentRuns, previousRuns, linkedIssues, auditLogs, schedulesData, myPending] = await Promise.all([
    prisma.project.findMany({
      where: { isArchived: false, ...selectedProjectWhere },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { suites: true, testCases: true, testRuns: true } },
        testCases: { select: { id: true, automationStatus: true, suiteId: true, priority: true, title: true } },
        testRuns: {
          orderBy: { createdAt: "desc" },
          take: 12,
          include: { results: { select: { status: true } } },
        },
      },
    }),
    // INVALID is excluded alongside IN_PROGRESS: everything downstream of this
    // query is a statement about the build — pass rate, per-project health, the
    // heatmap, the riskiest cases — and a case marked invalid says the test was
    // written wrong, so counting it as a non-pass would blame the build for it.
    prisma.testRunResult.findMany({
      where: { updatedAt: { gte: currentStart, lte: now }, status: { notIn: ["IN_PROGRESS", "INVALID"] }, ...resultProjectWhere },
      select: {
        status: true,
        updatedAt: true,
        testRun: { select: { id: true, title: true, createdAt: true, project: { select: { code: true, name: true } } } },
        testCase: { select: { id: true, title: true, priority: true, suite: { select: { title: true } } } },
      },
    }),
    prisma.testRunResult.findMany({
      where: { updatedAt: { gte: previousStart, lt: currentStart }, status: { notIn: ["IN_PROGRESS", "INVALID"] }, ...resultProjectWhere },
      select: { status: true },
    }),
    // What is left to run, counted in test cases.
    //
    // The obvious query — count IN_PROGRESS results — counts rows, and a case
    // that appears in twenty runs is twenty rows. STSD reported 6,149 "cases
    // not yet run" against a suite of 2,234. `distinct` collapses that back to
    // cases.
    //
    // Only runs that are still open count. A case left unrun in a run somebody
    // aborted is not waiting for anyone; nobody is going back to it, and
    // listing it as outstanding work means the number never comes down.
    prisma.testRunResult.findMany({
      where: { status: "IN_PROGRESS", testRun: { status: "ACTIVE", ...runProjectWhere } },
      select: { caseId: true, testRun: { select: { projectId: true } } },
      distinct: ["caseId"],
    }),
    prisma.testRun.findMany({
      where: { createdAt: { gte: currentStart, lte: now }, ...runProjectWhere },
      select: { id: true, title: true, status: true, createdAt: true, project: { select: { code: true, name: true } }, results: { select: { status: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.testRun.findMany({
      where: { createdAt: { gte: previousStart, lt: currentStart }, ...runProjectWhere },
      select: { id: true },
    }),
    prisma.linkedIssue.findMany({
      where: issueProjectWhere,
      orderBy: { createdAt: "desc" },
      take: 24,
      select: { id: true, key: true, summary: true, severity: true, status: true, url: true, project: { select: { code: true } } },
    }),
    prisma.auditLog.findMany({
      where: auditProjectWhere,
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { user: { select: { name: true, email: true } }, project: { select: { code: true, name: true } } },
    }),
    prisma.pipelineSchedule.findMany({
      where: { isActive: true, ...scheduleProjectWhere },
      orderBy: { createdAt: "desc" },
      take: 4,
      include: { project: { select: { code: true, name: true } } },
    }),
    userId
      ? prisma.testRunResult.findMany({
          where: { assigneeId: userId, status: "IN_PROGRESS", testRun: { status: "ACTIVE", ...runProjectWhere } },
          take: 4,
          include: {
            testRun: { select: { id: true, title: true, project: { select: { code: true, name: true } } } },
            testCase: { select: { title: true, priority: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const totalCases = projectData.reduce((sum, project) => sum + project._count.testCases, 0);
  const totalRuns = projectData.reduce((sum, project) => sum + project._count.testRuns, 0);
  const totalAutomated = projectData.reduce(
    (sum, project) => sum + project.testCases.filter((testCase) => testCase.automationStatus === "AUTOMATED").length,
    0,
  );
  const currentExecuted = currentResults.length;
  const currentPassed = currentResults.filter((result) => result.status === "PASSED").length;
  const previousExecuted = previousResults.length;
  const previousPassed = previousResults.filter((result) => result.status === "PASSED").length;
  const passRate = currentExecuted ? (currentPassed / currentExecuted) * 100 : 0;
  const previousPassRate = previousExecuted ? (previousPassed / previousExecuted) * 100 : 0;
  const automationRate = totalCases ? (totalAutomated / totalCases) * 100 : 0;

  const projectResultMap = new Map<string, { passed: number; total: number }>();
  const projectDailyMap = new Map<string, Map<string, { passed: number; total: number }>>();
  for (const result of currentResults) {
    const code = result.testRun.project.code;
    const current = projectResultMap.get(code) || { passed: 0, total: 0 };
    current.total += 1;
    if (result.status === "PASSED") current.passed += 1;
    projectResultMap.set(code, current);

    const day = dateKey(result.updatedAt);
    const days = projectDailyMap.get(code) || new Map<string, { passed: number; total: number }>();
    const dayValue = days.get(day) || { passed: 0, total: 0 };
    dayValue.total += 1;
    if (result.status === "PASSED") dayValue.passed += 1;
    days.set(day, dayValue);
    projectDailyMap.set(code, days);
  }

  const projects = projectData
    .map((project) => {
      const resultStats = projectResultMap.get(project.code);
      const health = resultStats?.total ? Math.round((resultStats.passed / resultStats.total) * 100) : 0;
      const automated = project.testCases.filter((testCase) => testCase.automationStatus === "AUTOMATED").length;
      const auto = project.testCases.length ? Math.round((automated / project.testCases.length) * 100) : 0;
      const activeRuns = project.testRuns.filter((run) => run.status === "ACTIVE").length;
      const latestRun = project.testRuns[0];
      const recentHealth = project.testRuns.slice(0, 7).reverse().map((run) => {
        // Same rule as everywhere else — see lib/run-stats.ts.
        const { decided, passRate } = runStats(run.results);
        return decided ? passRate : health;
      });
      const [healthBg, healthColor] = healthTone(health);
      const [iconBg, iconColor] = projectBadgeTone(project.code);
      return {
        code: project.code,
        name: project.name,
        abbr: project.code.slice(0, 2).toUpperCase(),
        cases: project._count.testCases,
        suites: project._count.suites,
        health,
        healthBg,
        healthColor,
        auto,
        autow: `${auto}%`,
        activeRuns,
        totalRuns: project._count.testRuns,
        lastActivity: formatAge(latestRun?.createdAt),
        actDot: latestRun && latestRun.createdAt >= daysAgo(2) ? "var(--success)" : "var(--text-faint)",
        spark: sparkFn(recentHealth.length ? recentHealth : [health, health]),
        sparkColor: recentHealth.at(-1)! >= recentHealth[0] ? "var(--success)" : "var(--danger)",
        iconBg,
        iconColor,
      };
    })
    .sort((a, b) => b.health - a.health || b.cases - a.cases)
    .map((project, index) => ({ ...project, rank: index + 1 }));

  const pendingByProject = new Map<string, number>();
  for (const row of pendingCaseRows) {
    const id = row.testRun.projectId;
    pendingByProject.set(id, (pendingByProject.get(id) ?? 0) + 1);
  }
  const pendingCases = pendingCaseRows.length;
  const totalCasesInScope = projectData.reduce((sum, project) => sum + project.testCases.length, 0);

  /**
   * What each project looks like across the runs this page already holds.
   *
   * The table is ordered worst first: the reason to open a dashboard is the
   * project that is not ready, and making someone sort for it every morning is
   * the page failing at its one job.
   */
  const projectRows = projectData
    .map((project) => {
      const pooled = runStats(project.testRuns.flatMap((run) => run.results));
      const latest = project.testRuns[0];
      return {
        code: project.code,
        name: project.name,
        passRate: pooled.judged > 0 ? pooled.passRate : null,
        failed: pooled.failed,
        blocked: pooled.blocked,
        invalid: pooled.invalid,
        // Cases still to run, not result rows — see the query above.
        untested: pendingByProject.get(project.id) ?? 0,
        cases: project.testCases.length,
        lastRun: latest ? formatAge(latest.createdAt) : "never",
      };
    })
    .sort((a, b) => (a.passRate ?? 101) - (b.passRate ?? 101));

  /**
   * The two or three things worth acting on, named and linked.
   *
   * Each one says what is wrong and where it is fixed, because the gap between
   * "STSD is at 90%" and "someone has to go run 6,160 cases" is the whole
   * distance between a number and a decision.
   */
  const attention = projectRows
    .flatMap((row) => {
      const items: Array<{ tone: "bad" | "warn"; title: string; detail: string; href: string; cta: string }> = [];
      if (row.cases > 0 && row.untested / row.cases >= 0.2) {
        // No coverage percentage here. A case can be decided in one run and
        // still waiting in another, so "covered" and "not yet run" overlap;
        // subtracting one from the other produced "22 of 22 cases not yet run,
        // pass rate 63% covers the other 0%".
        items.push({
          tone: "bad",
          title: `${row.name} · ${row.untested.toLocaleString()} of ${row.cases.toLocaleString()} cases still to run`,
          detail: `They are waiting in runs that are still open.` +
            (row.failed || row.blocked ? ` Of what has been judged, ${row.failed} failed and ${row.blocked} are blocked.` : ""),
          href: `/projects/${row.code}/repository`,
          cta: "Open repository",
        });
      }
      if (row.invalid > 0) {
        items.push({
          tone: "warn",
          title: `${row.name} · ${row.invalid} test ${row.invalid === 1 ? "case" : "cases"} marked invalid`,
          detail: "These cases do not match their acceptance criteria and need rewriting. They are left out of the pass rate.",
          href: `/projects/${row.code}/repository`,
          cta: "Review cases",
        });
      }
      return items;
    })
    .slice(0, 3);

  /**
   * Every run on the page, oldest first.
   *
   * This drew a single project for a while — whichever had the most runs —
   * which answered a question nobody asked on a workspace dashboard. The page
   * already has a project filter, so the chart obeys it like every other panel
   * does: all projects until someone narrows it, then just that one.
   *
   * Capped at the most recent 40 so the line stays readable; each point keeps
   * its project and run title for the tooltip.
   */
  const trendRuns = projectData
    .flatMap((project) =>
      project.testRuns.map((run) => {
        const st = runStats(run.results);
        return {
          code: project.code,
          title: run.title,
          when: run.createdAt,
          rate: st.judged > 0 ? st.passRate : null,
        };
      }),
    )
    .filter((r): r is { code: string; title: string; when: Date; rate: number } => r.rate !== null)
    .sort((a, b) => a.when.getTime() - b.when.getTime())
    .slice(-40);

  const dayKeys = Array.from({ length: timeframe }, (_, index) => dateKey(daysAgo(timeframe - 1 - index)));
  const heat: HeatRow[] = projects.map((project) => {
    const daily = projectDailyMap.get(project.code);
    return {
      name: project.name,
      cells: dayKeys.map((day) => {
        const value = daily?.get(day);
        const rate = value?.total ? Math.round((value.passed / value.total) * 100) : null;
        return { rate, varRef: heatColor(rate) };
      }),
    };
  });

  const caseRiskMap = new Map<string, { title: string; proj: string; failed: number; total: number }>();
  for (const result of currentResults) {
    const key = result.testCase.id;
    const item = caseRiskMap.get(key) || { title: result.testCase.title, proj: result.testRun.project.code, failed: 0, total: 0 };
    item.total += 1;
    if (result.status === "FAILED" || result.status === "BLOCKED") item.failed += 1;
    caseRiskMap.set(key, item);
  }
  const topFailing = [...caseRiskMap.values()]
    .filter((item) => item.failed > 0)
    .sort((a, b) => b.failed / b.total - a.failed / a.total)
    .slice(0, 4)
    .map<RiskItem>((item) => {
      const [projBg, projColor] = projectBadgeTone(item.proj);
      return {
        proj: item.proj,
        title: item.title,
        metric: formatPct((item.failed / item.total) * 100),
        metricColor: "var(--danger)",
        projBg,
        projColor,
        href: `/projects/${item.proj}/repository`,
      };
    });
  const openDefects = linkedIssues
    .filter((issue) => !issue.status || !/closed|done|resolved|fixed/i.test(issue.status))
    .slice(0, 4)
    .map<RiskItem>((issue) => {
      const [projBg, projColor] = projectBadgeTone(issue.project.code);
      return {
        proj: issue.project.code,
        title: issue.summary,
        metric: issue.severity || issue.key,
        metricColor: issue.severity === "P1" || issue.severity === "BLOCKER" ? "var(--danger)" : "var(--warning)",
        projBg,
        projColor,
        href: issue.url || `/dashboards`,
      };
    });
  const riskCards = [
    { title: selectedProject ? "Top failing — selected project" : "Top failing — across all projects", icon: TrendingDown, iconColor: "var(--danger)", badge: topFailing.length ? `${topFailing.length}` : "0", badgeBg: "var(--danger-soft)", badgeColor: "var(--danger)", items: topFailing },
    { title: selectedProject ? "Open defects — selected project" : "Open defects — across all projects", icon: Bug, iconColor: "var(--warning)", badge: `${openDefects.length}`, badgeBg: "var(--warning-soft)", badgeColor: "var(--warning)", items: openDefects },
  ];

  const mywork: WorkItem[] = myPending.map((item) => {
    const priority = priorityMeta(item.testCase.priority);
    return {
      title: item.testCase.title,
      proj: item.testRun.project.name,
      href: `/projects/${item.testRun.project.code}/runs/${item.testRun.id}`,
      statusIcon: Circle,
      statusColor: "var(--skip)",
      priIcon: priority.icon,
      priColor: priority.color,
    };
  });

  const activity: ActivityItem[] = auditLogs.map((entry) => ({
    who: entry.user?.name || entry.user?.email || "System",
    action: entry.action.toLowerCase().replaceAll("_", " "),
    proj: entry.project.code,
    when: formatAge(entry.createdAt),
    icon: entry.action.includes("DELETE") ? XCircle : entry.action.includes("CREATE") ? CheckSquare : Activity,
    iconBg: entry.action.includes("DELETE") ? "var(--danger-soft)" : "var(--primary-soft)",
    iconColor: entry.action.includes("DELETE") ? "var(--danger)" : "var(--primary-text)",
  }));

  const schedules: ScheduleItem[] = schedulesData.map((schedule) => ({
    name: schedule.title,
    proj: schedule.project.name,
    cron: schedule.cron,
    when: "active",
    icon: scheduleIcon(schedule.cron),
  }));
  const scopeLabel = selectedProject ? "selected project" : "all projects";

  /**
   * The four figures, taken from the same results the table below is built
   * from.
   *
   * They used to be windowed while the table was not, so a workspace whose
   * last run was months ago read "Pass rate 0%, Failed 0" over a table full of
   * failures. Two numbers describing the same thing have to be counted the
   * same way; the timeframe filter still governs the heatmap and activity
   * further down, which really are about a period.
   */
  const pooled = runStats(projectData.flatMap((project) => project.testRuns.flatMap((run) => run.results)));
  const tiles = [
    { key: "pass", hue: "var(--d-ok)", label: "Pass rate", icon: CheckCircle2,
      value: pooled.judged > 0 ? `${pooled.passRate}%` : "—",
      note: pooled.judged > 0 ? `of ${nf.format(pooled.judged)} judged` : "nothing judged yet",
      noteColor: "var(--d-fg-3)" },
    { key: "failed", hue: "var(--d-bad)", label: "Failed", icon: XCircle,
      value: nf.format(pooled.failed),
      note: pooled.judged > 0 ? `${Math.round((pooled.failed / pooled.judged) * 100)}% of judged` : "",
      noteColor: "var(--d-bad)" },
    { key: "blocked", hue: "var(--d-warn)", label: "Blocked", icon: MinusCircle,
      value: nf.format(pooled.blocked),
      note: pooled.invalid ? `${nf.format(pooled.invalid)} invalid` : "",
      noteColor: "var(--d-warn)" },
    { key: "untested", hue: "var(--d-accent)", label: "Not yet run", icon: Circle,
      value: nf.format(pendingCases),
      note: `of ${nf.format(totalCasesInScope)} cases`,
      noteColor: "var(--d-fg-3)" },
  ];

  return (
    <div className={`${inter.className} qm-dash min-h-screen text-[14px] leading-[1.52] antialiased`}>
      <div className="mx-auto w-full max-w-[1360px] px-[18px] pb-[60px] pt-[20px]">

        <div className="mb-[16px] flex flex-wrap items-center gap-[12px]">
          <h1 className="text-[24px] font-semibold tracking-[-0.028em]">Dashboard</h1>
          <span className="text-[13.5px]" style={{ color: "var(--d-fg-3)" }}>
            {selectedProject ? projectData[0]?.name || selectedProject : `${projectData.length} projects`} · last {timeframe} days
          </span>
          <div className="flex-1" />
          <DashboardFilters projects={allProjectsForFilter} selectedProject={selectedProject} timeframe={timeframe} />
        </div>

        <div className="mb-[16px] grid grid-cols-2 gap-[14px] lg:grid-cols-4">
          {tiles.map((t) => {
            const Icon = t.icon;
            return (
              <div key={t.key} className="qm-tile px-[16px] pb-[12px] pt-[14px]" style={{ ["--hue" as any]: t.hue }}>
                <div className="relative flex items-center gap-[9px]">
                  <span className="grid h-[29px] w-[29px] shrink-0 place-items-center rounded-[8px]"
                        style={{ color: t.hue, background: `color-mix(in srgb, ${t.hue} 16%, transparent)`,
                                 border: `1px solid color-mix(in srgb, ${t.hue} 26%, transparent)` }}>
                    <Icon size={15} />
                  </span>
                  <span className="text-[13.5px] font-medium" style={{ color: "var(--d-fg-2)" }}>{t.label}</span>
                </div>
                <div className="relative mt-[9px] flex items-baseline gap-[8px]">
                  <span className="text-[31px] font-semibold tracking-[-0.04em]">{t.value}</span>
                  {t.note ? <span className="text-[13px] font-semibold" style={{ color: t.noteColor }}>{t.note}</span> : null}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mb-[16px] grid grid-cols-1 gap-[16px] xl:grid-cols-[minmax(0,1.9fr)_minmax(300px,1fr)]">
          <section className="qm-panel">
            <div className="flex items-center justify-between gap-[14px] px-[16px] py-[11px]"
                 style={{ borderBottom: "1px solid var(--d-line)" }}>
              <h2 className="text-[15px] font-semibold">
                Pass rate per run · {selectedProject ? projectData[0]?.name || selectedProject : "all projects"}
              </h2>
              <span className="text-[13px]" style={{ color: "var(--d-fg-3)" }}>
                {trendRuns.length} {trendRuns.length === 1 ? "run" : "runs"}
              </span>
            </div>
            <div className="px-[14px] pb-[4px] pt-[12px]"><TrendChart runs={trendRuns} /></div>
          </section>

          <section className="qm-panel">
            <div className="flex items-center justify-between gap-[14px] px-[16px] py-[11px]"
                 style={{ borderBottom: "1px solid var(--d-line)" }}>
              <h2 className="text-[15px] font-semibold">Needs attention</h2>
              <span className="text-[13px]" style={{ color: "var(--d-fg-3)" }}>{attention.length} items</span>
            </div>
            {attention.length ? attention.map((a, i) => (
              <Link key={i} href={a.href}
                    className="grid grid-cols-[auto_1fr] items-start gap-[13px] px-[16px] py-[12px] transition-colors"
                    style={{ borderTop: i ? "1px solid var(--d-line-soft)" : undefined }}>
                <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[7px]"
                      style={{ color: a.tone === "bad" ? "var(--d-bad)" : "var(--d-warn)",
                               background: a.tone === "bad" ? "var(--d-bad-soft)" : "var(--d-warn-soft)" }}>
                  {a.tone === "bad" ? <TrendingDown size={15} /> : <Bug size={15} />}
                </span>
                <span className="min-w-0">
                  <span className="block text-[14.5px] font-semibold">{a.title}</span>
                  <span className="mt-[2px] block text-[13.5px]" style={{ color: "var(--d-fg-2)" }}>{a.detail}</span>
                  <span className="mt-[6px] flex items-center gap-[5px] text-[13.5px] font-medium"
                        style={{ color: "var(--d-accent)" }}>{a.cta}<ChevronRight size={14} /></span>
                </span>
              </Link>
            )) : (
              <div className="px-[16px] py-[34px] text-center text-[13.5px]" style={{ color: "var(--d-fg-3)" }}>
                Nothing is waiting on anyone. Every project is covered.
              </div>
            )}
          </section>
        </div>

        <section className="qm-panel mb-[16px]">
          <div className="flex items-center justify-between gap-[14px] px-[16px] py-[11px]"
               style={{ borderBottom: "1px solid var(--d-line)" }}>
            <h2 className="text-[15px] font-semibold">Projects</h2>
            <span className="text-[13px]" style={{ color: "var(--d-fg-3)" }}>worst first</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr style={{ background: "var(--d-panel-2)", borderBottom: "1px solid var(--d-line)" }}>
                  {["Project", "Pass rate", "Failed", "Blocked", "Invalid", "Not yet run", "Last run"].map((h, i) => (
                    <th key={h} className={`px-[16px] py-[8px] text-[12.5px] font-semibold whitespace-nowrap ${i ? "text-right" : "text-left"}`}
                        style={{ color: "var(--d-fg-2)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {projectRows.map((row) => (
                  <tr key={row.code} className="transition-colors hover:bg-[var(--d-panel-2)]"
                      style={{ borderBottom: "1px solid var(--d-line-soft)" }}>
                    <td className="h-[var(--d-row)] whitespace-nowrap px-[16px]">
                      <Link href={`/projects/${row.code}/dashboards`} className="inline-flex items-baseline">
                        <span className="font-semibold">{row.code}</span>
                        <span className="ml-[9px] text-[13.5px]" style={{ color: "var(--d-fg-3)" }}>{row.name}</span>
                      </Link>
                    </td>
                    <td className="h-[var(--d-row)] whitespace-nowrap px-[16px] text-right">
                      {row.passRate === null ? <span style={{ color: "var(--d-fg-3)", opacity: .5 }}>—</span> : (
                        <span className="inline-flex items-center justify-end gap-[8px]">
                          <span className="h-[7px] w-[7px] shrink-0 rounded-full"
                                style={{ background: row.passRate >= 95 ? "var(--d-ok)" : row.passRate >= 90 ? "var(--d-warn)" : "var(--d-bad)" }} />
                          <span className="w-[42px] text-right text-[14.5px] font-semibold">{row.passRate}%</span>
                        </span>
                      )}
                    </td>
                    {([["failed", row.failed, "bad"], ["blocked", row.blocked, "warn"], ["invalid", row.invalid, "warn"], ["untested", row.untested, "mut"]] as const).map(([k, v, tone]) => (
                      <td key={k} className="h-[var(--d-row)] whitespace-nowrap px-[16px] text-right">
                        {v ? (
                          <span className="inline-flex h-[23px] items-center rounded-[5px] px-[9px] text-[13px] font-semibold"
                                style={tone === "bad" ? { background: "var(--d-bad-soft)", color: "var(--d-bad)" }
                                     : tone === "warn" ? { background: "var(--d-warn-soft)", color: "var(--d-warn)" }
                                     : { background: "color-mix(in srgb, var(--d-fg) 8%, transparent)", color: "var(--d-fg-2)" }}>
                            {v.toLocaleString()}
                          </span>
                        ) : <span style={{ color: "var(--d-fg-3)", opacity: .5 }}>—</span>}
                      </td>
                    ))}
                    <td className="h-[var(--d-row)] whitespace-nowrap px-[16px] text-right text-[13.5px]"
                        style={{ color: "var(--d-fg-3)" }}>{row.lastRun}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="mb-[14px] rounded-[12px] border border-border bg-surface p-[16px] shadow-sm">
          <div className="mb-[14px] flex items-center justify-between">
            <div className="text-[14.5px] font-semibold">Quality grid <span className="text-[12.5px] font-normal text-text-faint">· daily pass rate per project · {timeframe}d</span></div>
            <div className="flex items-center gap-[6px] text-[11px] text-text-faint">low<span className="h-[11px] w-[11px] rounded-[3px] bg-[var(--heat-0)]" /><span className="h-[11px] w-[11px] rounded-[3px] bg-[var(--heat-2)]" /><span className="h-[11px] w-[11px] rounded-[3px] bg-[var(--heat-4)]" />high</div>
          </div>
          <div className="flex flex-col gap-[6px]">
            {heat.length ? heat.map((row, i) => (
              <div key={i} className="flex items-center gap-[10px]">
                <div className="w-[96px] shrink-0 truncate text-right text-[12px] text-text-muted">{row.name}</div>
                <div className="flex flex-1 gap-[3px]">{row.cells.map((c, j) => <div key={j} title={c.rate === null ? "No runs" : `${c.rate}% pass`} className="h-[16px] flex-1 rounded-[3px]" style={{ background: c.varRef }} />)}</div>
              </div>
            )) : <div className="py-6 text-center text-[13px] text-text-muted">No execution data in the last 30 days.</div>}
          </div>
        </div>

        <div className="mb-[14px] grid grid-cols-2 gap-[14px]">
          {riskCards.map((rc, i) => {
            const Icon = rc.icon;
            return (
              <div key={i} className="rounded-[12px] border border-border bg-surface p-[16px] shadow-sm">
                <div className="mb-[6px] flex items-center gap-[8px]"><Icon size={18} style={{ color: rc.iconColor }} /><span className="text-[14px] font-semibold">{rc.title}</span><span className="ml-auto rounded-full p-[1px_8px] text-[11px] font-bold" style={{ background: rc.badgeBg, color: rc.badgeColor }}>{rc.badge}</span></div>
                {rc.items.length ? rc.items.map((it, j) => (
                  <Link key={j} href={it.href} className="flex items-center gap-[9px] border-t border-border py-[8px]">
                    <span className="shrink-0 rounded-[6px] p-[1px_7px] text-[10px] font-bold" style={{ background: it.projBg, color: it.projColor }}>{it.proj}</span>
                    <div className="min-w-0 flex-1 truncate text-[12.5px] font-medium">{it.title}</div>
                    <span className="tabular-nums text-[12px] font-bold" style={{ color: it.metricColor }}>{it.metric}</span>
                  </Link>
                )) : <div className="border-t border-border py-[18px] text-[12.5px] text-text-muted">No items to review.</div>}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-[14px]">
          <div className="overflow-hidden rounded-[12px] border border-border bg-surface shadow-sm">
            <div className="flex items-center justify-between border-b border-border p-[14px_16px]"><div className="text-[14px] font-semibold">My work <span className="text-[12px] font-normal text-text-faint">· {scopeLabel}</span></div><span className="rounded-full bg-primary-soft p-[2px_8px] text-[11px] font-bold text-primary">{mywork.length}</span></div>
            {mywork.length ? mywork.map((m, i) => {
              const StatusIcon = m.statusIcon;
              const PriIcon = m.priIcon;
              return <Link href={m.href} key={i} className="flex items-center gap-[10px] border-b border-border p-[10px_16px] last:border-b-0"><StatusIcon size={17} style={{ color: m.statusColor }} /><div className="min-w-0 flex-1"><div className="truncate text-[12.5px] font-medium">{m.title}</div><div className="text-[10.5px] text-text-faint">{m.proj}</div></div><PriIcon size={15} style={{ color: m.priColor }} /></Link>;
            }) : <div className="p-[18px_16px] text-[12.5px] text-text-muted">No assigned active work.</div>}
          </div>

          <div className="rounded-[12px] border border-border bg-surface p-[16px] shadow-sm">
            <div className="mb-[13px] text-[14px] font-semibold">Org activity</div>
            <div className="flex flex-col">
              {activity.length ? activity.map((a, i) => {
                const Icon = a.icon;
                return <div key={i} className="flex gap-[11px]"><div className="flex shrink-0 flex-col items-center"><div className="flex h-[26px] w-[26px] items-center justify-center rounded-full" style={{ background: a.iconBg, color: a.iconColor }}><Icon size={14} /></div>{i !== activity.length - 1 && <div className="my-[3px] min-h-[8px] w-[2px] flex-1 bg-border" />}</div><div className="min-w-0 pb-[14px]"><div className="text-[12.5px]"><span className="font-semibold">{a.who}</span> <span className="text-text-muted">{a.action}</span></div><div className="mt-[2px] text-[10.5px] text-text-faint">{a.proj} · {a.when}</div></div></div>;
              }) : <div className="text-[12.5px] text-text-muted">No recent activity.</div>}
            </div>
          </div>

          <div className="rounded-[12px] border border-border bg-surface p-[16px] shadow-sm">
            <div className="mb-[13px] text-[14px] font-semibold">Upcoming schedules <span className="text-[12px] font-normal text-text-faint">· {scopeLabel}</span></div>
            <div className="flex flex-col gap-[12px]">
              {schedules.length ? schedules.map((s, i) => {
                const Icon = s.icon;
                return <div key={i} className="flex items-center gap-[10px]"><div className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] bg-surface-hover"><Icon size={17} className="text-text-muted" /></div><div className="min-w-0 flex-1"><div className="truncate text-[12.5px] font-medium">{s.name}</div><div className="text-[10.5px] text-text-faint">{s.proj} · <span className="font-mono">{s.cron}</span></div></div><span className="text-[11px] font-bold text-primary">{s.when}</span></div>;
              }) : <div className="text-[12.5px] text-text-muted">No active schedules.</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
