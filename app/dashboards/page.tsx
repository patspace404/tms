import type { ComponentType, CSSProperties } from "react";
import Link from "next/link";
import { Inter } from "next/font/google";
import { getServerSession } from "next-auth/next";
import {
  Activity,
  ArrowUpRight,
  Bot,
  Bug,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ChevronsUp,
  Circle,
  GripHorizontal,
  Grid3X3,
  Layers,
  MinusCircle,
  Moon,
  PlayCircle,
  TriangleAlert,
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
import { DashboardEmpty, ExecutionBreakdown, MetricCard, PanelHeading, TrendChart, numberFormat as nf } from "./components/DashboardVisuals";
import styles from "./dashboard.module.css";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export const dynamic = "force-dynamic";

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
  statusIcon: ComponentType<{ size?: number; style?: CSSProperties }>;
  statusColor: string;
  priIcon: ComponentType<{ size?: number; style?: CSSProperties }>;
  priColor: string;
  priority: string;
};

type ActivityItem = {
  who: string;
  action: string;
  proj: string;
  when: string;
  icon: ComponentType<{ size?: number }>;
  iconBg: string;
  iconColor: string;
};

type ScheduleItem = {
  name: string;
  proj: string;
  cron: string;
  when: string;
  icon: ComponentType<{ size?: number; className?: string }>;
};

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
  const userId = (session?.user as { id?: string } | undefined)?.id;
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
          failed: st.failed,
          blocked: st.blocked,
        };
      }),
    )
    .filter((run): run is typeof run & { rate: number } => run.rate !== null)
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
    { title: "Top failing", icon: TrendingDown, iconColor: "var(--danger)", badge: topFailing.length ? `${topFailing.length}` : "0", badgeBg: "var(--danger-soft)", badgeColor: "var(--danger)", items: topFailing },
    { title: "Open defects", icon: Bug, iconColor: "var(--warning)", badge: `${openDefects.length}`, badgeBg: "var(--warning-soft)", badgeColor: "var(--warning)", items: openDefects },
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
      priority: item.testCase.priority ? `${item.testCase.priority.toLowerCase()} priority` : "Priority unspecified",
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
    { tone: "passed", label: "Pass rate", icon: CheckCircle2,
      value: pooled.judged > 0 ? `${pooled.passRate}%` : "—",
      note: pooled.judged > 0 ? `of ${nf.format(pooled.judged)} judged results` : "No judged results yet",
      series: trendRuns.map((run) => run.rate) },
    { tone: "failed", label: "Failed", icon: XCircle,
      value: nf.format(pooled.failed),
      note: pooled.judged > 0 ? `${Math.round((pooled.failed / pooled.judged) * 100)}% of judged results` : "In recent runs",
      series: trendRuns.map((run) => run.failed) },
    { tone: "blocked", label: "Blocked", icon: MinusCircle,
      value: nf.format(pooled.blocked),
      note: pooled.invalid ? `${nf.format(pooled.invalid)} invalid in the same runs` : "In recent runs",
      series: trendRuns.map((run) => run.blocked) },
    { tone: "pending", label: "Not yet run", icon: Circle,
      value: nf.format(pendingCases),
      note: `of ${nf.format(totalCasesInScope)} cases` },
  ] as const;
  const scopeName = selectedProject ? projectData[0]?.name || selectedProject : "All projects";
  const coverage = totalCases ? formatPct(automationRate) : "—";

  return (
    <main id="dashboard-main" className={`${inter.className} ${styles.dashboard}`}>
      <header className={styles.pageHeading}>
        <div>
          <h1>Quality overview</h1>
          <p>{selectedProject ? scopeName : `QA overview across ${projectData.length} ${projectData.length === 1 ? "project" : "projects"}`}</p>
        </div>
        <DashboardFilters projects={allProjectsForFilter} selectedProject={selectedProject} timeframe={timeframe} />
      </header>

      <section aria-label="Key metrics" className={styles.metrics}>
        {tiles.map((tile) => <MetricCard key={tile.tone} {...tile} />)}
      </section>

      <div className={styles.analyticsGrid}>
        <section className={`${styles.panel} ${styles.trendPanel}`} aria-labelledby="dashboard-trend">
          <PanelHeading
            id="dashboard-trend" title="Pass rate per run" description={scopeName} icon={Activity}
            aside={<span className={styles.pill}>{trendRuns.length} {trendRuns.length === 1 ? "run" : "runs"}</span>}
          />
          <TrendChart runs={trendRuns} />
        </section>

        <section className={`${styles.panel} ${styles.executionPanel}`} aria-labelledby="dashboard-execution">
          <PanelHeading id="dashboard-execution" title="Execution breakdown" description="Results across recent runs" icon={PlayCircle} />
          <ExecutionBreakdown stats={pooled} />
        </section>
      </div>

      <div className={styles.projectGrid}>
        <section className={styles.panel} aria-labelledby="dashboard-projects">
          <PanelHeading
            id="dashboard-projects" title="Project health" description="Recent runs, lowest pass rate first" icon={Layers}
            aside={<span className={styles.pill}>{projectRows.length} {projectRows.length === 1 ? "project" : "projects"}</span>}
          />
          {projectRows.length ? (
            <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Project health table">
              <table className={styles.projectTable}>
                <thead>
                  <tr>
                    {["Project", "Pass rate", "Failed", "Blocked", "Invalid", "Not yet run", "Last run"].map((heading) => (
                      <th key={heading} scope="col">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {projectRows.map((row) => {
                    const [projectBackground, projectColor] = projectBadgeTone(row.code);
                    return (
                      <tr key={row.code}>
                        <th scope="row">
                          <Link href={`/projects/${row.code}/dashboards`} className={styles.projectLink}>
                            <span className={styles.projectMark} style={{ background: projectBackground, color: projectColor }} aria-hidden="true">
                              {row.code.slice(0, 2)}
                            </span>
                            <span><strong>{row.name}</strong><small>{row.code}</small></span>
                          </Link>
                        </th>
                        <td>
                          {row.passRate === null ? <span className={styles.noValue}>—</span> : (
                            <span className={styles.healthRate} data-tone={row.passRate >= 95 ? "passed" : row.passRate >= 90 ? "blocked" : "failed"}>
                              <i aria-hidden="true" />{row.passRate}%
                            </span>
                          )}
                        </td>
                        {([
                          ["failed", row.failed], ["blocked", row.blocked], ["invalid", row.invalid], ["pending", row.untested],
                        ] as const).map(([tone, value]) => (
                          <td key={tone}>
                            {value ? <span className={styles.status} data-tone={tone}>{nf.format(value)}</span> : <span className={styles.noValue}>—</span>}
                          </td>
                        ))}
                        <td className={styles.noValue}>{row.lastRun}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <DashboardEmpty>No projects in this view.</DashboardEmpty>}
        </section>

        <section className={styles.panel} aria-labelledby="dashboard-attention">
          <PanelHeading
            id="dashboard-attention" title="Needs attention" icon={TriangleAlert}
            aside={<span className={styles.pill}>{attention.length} {attention.length === 1 ? "item" : "items"}</span>}
          />
          {attention.length ? (
            <ul className={styles.attentionList}>
              {attention.map((item) => (
                <li key={item.title}>
                  <Link href={item.href} className={styles.attentionLink} data-tone={item.tone === "bad" ? "failed" : "blocked"}>
                    <span className={styles.listIcon}>
                      {item.tone === "bad" ? <TrendingDown size={16} aria-hidden="true" /> : <Bug size={16} aria-hidden="true" />}
                    </span>
                    <span className={styles.attentionContent}>
                      <strong>{item.title}</strong>
                      <span>{item.detail}</span>
                      <span className={styles.inlineAction}>{item.cta}<ArrowUpRight size={13} aria-hidden="true" /></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <DashboardEmpty icon={CheckCircle2}>No project alerts in this view.</DashboardEmpty>}
        </section>
      </div>

      <div className={styles.analyticsGrid}>
        <section className={styles.panel} aria-labelledby="dashboard-quality">
          <PanelHeading
            id="dashboard-quality" title="Quality grid" description={`Daily pass rate by project · last ${timeframe} days`} icon={Grid3X3}
            aside={<span className={styles.heatLegend} aria-label="Pass rate from low to high">Low<i /><i /><i />High</span>}
          />
          {heat.some((row) => row.cells.some((cell) => cell.rate !== null)) ? (
            <div className={`${styles.tableScroll} ${styles.heatScroll}`} tabIndex={0} role="region" aria-label="Daily quality grid">
              <table className={styles.heatTable} style={{ "--heat-width": `${timeframe * 11 + 132}px` } as CSSProperties}>
                <caption className="sr-only">Daily pass rate by project</caption>
                <thead>
                  <tr>
                    <th scope="col">Project</th>
                    {dayKeys.map((day) => <th scope="col" key={day}><span className="sr-only">{day}</span></th>)}
                  </tr>
                </thead>
                <tbody>
                  {heat.map((row, index) => (
                    <tr key={projects[index].code}>
                      <th scope="row" title={row.name}>{row.name}</th>
                      {row.cells.map((cell, day) => (
                        <td key={dayKeys[day]} title={`${dayKeys[day]} · ${cell.rate === null ? "No results" : `${cell.rate}% pass`}`}>
                          <span className={styles.heatCell} style={{ background: cell.varRef }} aria-hidden="true" />
                          <span className="sr-only">{cell.rate === null ? "No results" : `${cell.rate}%`}</span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <DashboardEmpty icon={Grid3X3}>No execution data in the last {timeframe} days.</DashboardEmpty>}
        </section>

        <section className={styles.panel} aria-labelledby="dashboard-automation">
          <PanelHeading id="dashboard-automation" title="Automation coverage" description={scopeName} icon={Bot} />
          {totalCases ? (
            <div className={styles.coverage}>
              <p className={styles.coverageValue}>{coverage}</p>
              <progress max={totalCases} value={totalAutomated} aria-label="Automated test cases" />
              <p>{nf.format(totalAutomated)} of {nf.format(totalCases)} test cases marked automated</p>
            </div>
          ) : <DashboardEmpty icon={Bot}>No test cases in this view.</DashboardEmpty>}
        </section>
      </div>

      <div className={styles.dualGrid}>
        {riskCards.map((card, index) => (
          <section key={card.title} className={styles.panel} aria-labelledby={`dashboard-risk-${index}`}>
            <PanelHeading
              id={`dashboard-risk-${index}`} title={card.title} description={scopeName} icon={card.icon}
              aside={<span className={styles.status} data-tone={index === 0 ? "failed" : "blocked"}>{card.badge}</span>}
            />
            {card.items.length ? (
              <ul className={styles.list}>
                {card.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <Link href={item.href} className={styles.listRow}>
                      <span className={styles.status} style={{ background: item.projBg, color: item.projColor }}>{item.proj}</span>
                      <span className={styles.listBody}><strong>{item.title}</strong></span>
                      <span className={styles.listMetric} style={{ color: item.metricColor }}>{item.metric}</span>
                      <ChevronRight size={15} className={styles.listChevron} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <DashboardEmpty>No items to review.</DashboardEmpty>}
          </section>
        ))}
      </div>

      <div className={styles.supportGrid}>
        <section className={styles.panel} aria-labelledby="dashboard-work">
          <PanelHeading id="dashboard-work" title="My work" description={scopeName} icon={ClipboardCheck} aside={<span className={styles.pill}>{mywork.length}</span>} />
          {mywork.length ? (
            <ul className={styles.list}>
              {mywork.map((item, index) => {
                const StatusIcon = item.statusIcon;
                const PriorityIcon = item.priIcon;
                return (
                  <li key={index}>
                    <Link href={item.href} className={styles.listRow}>
                      <StatusIcon size={17} style={{ color: item.statusColor }} />
                      <span className={styles.listBody}><strong>{item.title}</strong><small>{item.proj}</small></span>
                      <span title={item.priority} aria-label={item.priority}><PriorityIcon size={15} style={{ color: item.priColor }} /></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <DashboardEmpty>No assigned active work.</DashboardEmpty>}
        </section>

        <section className={styles.panel} aria-labelledby="dashboard-activity">
          <PanelHeading id="dashboard-activity" title="Recent activity" icon={Activity} />
          {activity.length ? (
            <ol className={styles.timeline}>
              {activity.map((item, index) => (
                <li key={index}>
                  <span className={styles.listIcon} style={{ background: item.iconBg, color: item.iconColor }}><item.icon size={15} /></span>
                  <span className={styles.listBody}>
                    <span><strong>{item.who}</strong> {item.action}</span>
                    <small>{item.proj} · {item.when}</small>
                  </span>
                </li>
              ))}
            </ol>
          ) : <DashboardEmpty icon={Activity}>No recent activity.</DashboardEmpty>}
        </section>

        <section className={styles.panel} aria-labelledby="dashboard-schedules">
          <PanelHeading id="dashboard-schedules" title="Upcoming schedules" description={scopeName} icon={CalendarDays} />
          {schedules.length ? (
            <ul className={styles.list}>
              {schedules.map((item, index) => (
                <li className={styles.listRow} key={index}>
                  <span className={styles.listIcon}><item.icon size={16} /></span>
                  <span className={styles.listBody}><strong>{item.name}</strong><small>{item.proj} · <code>{item.cron}</code></small></span>
                  <span className={styles.status} data-tone="passed">{item.when}</span>
                </li>
              ))}
            </ul>
          ) : <DashboardEmpty icon={CalendarDays}>No active schedules.</DashboardEmpty>}
        </section>
      </div>
    </main>
  );
}
