import type { Prisma, TestResultStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { openIssueStatusFilter } from "@/lib/dashboard-data";

const runSelect = {
  id: true, title: true, status: true, projectId: true, reportUrl: true,
  updatedAt: true, createdAt: true,
  project: { select: { code: true, name: true } },
  environment: { select: { title: true } },
  milestone: { select: { title: true, dueDate: true } },
} satisfies Prisma.TestRunSelect;

export type ReleaseRun = Prisma.TestRunGetPayload<{ select: typeof runSelect }>;
export type ReleaseCounts = Partial<Record<TestResultStatus, number>>;

export function releaseState(counts: ReleaseCounts) {
  const problems = (counts.FAILED ?? 0) + (counts.BLOCKED ?? 0);
  const pending = counts.IN_PROGRESS ?? 0;
  const review = (counts.INVALID ?? 0) + (counts.SKIPPED ?? 0);
  if (problems) return { label: "Needs attention", tone: "danger", rank: 3 } as const;
  if (pending) return { label: "Testing in progress", tone: "warning", rank: 2 } as const;
  if (review) return { label: "Review exceptions", tone: "warning", rank: 2 } as const;
  if (counts.PASSED) return { label: "Ready for review", tone: "success", rank: 0 } as const;
  return { label: "No results yet", tone: "neutral", rank: 1 } as const;
}

export function releaseRunHref(run: ReleaseRun, params: { status?: TestResultStatus; result?: string } = {}) {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.result) query.set("result", params.result);
  return `/projects/${run.project.code}/runs/${run.id}${query.size ? `?${query}` : ""}`;
}

export function releaseSummaryHref(run: ReleaseRun) {
  return `${releaseRunHref(run)}/summary`;
}

export function evidenceUrl(url: string | null | undefined) {
  if (url?.startsWith("/reports/") && !url.includes("\\") && !url.split("/").includes("..")) return url;
  if (url && /^https?:\/\//i.test(url)) return url;
  return null;
}

export async function releaseRuns(where: Prisma.TestRunWhereInput) {
  const runs = await prisma.testRun.findMany({
    where: { ...where, status: { in: ["ACTIVE", "COMPLETED"] } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    distinct: ["projectId"],
    select: runSelect,
  });
  if (!runs.length) return [];

  const grouped = await prisma.testRunResult.groupBy({
    by: ["runId", "status"],
    where: { runId: { in: runs.map(({ id }) => id) } },
    _count: { _all: true },
  });
  const byRun = new Map<string, ReleaseCounts>();
  for (const { runId, status, _count } of grouped) {
    const counts = byRun.get(runId) ?? {};
    counts[status] = _count._all;
    byRun.set(runId, counts);
  }
  return runs.map((run) => ({ run, counts: byRun.get(run.id) ?? {} }));
}

export type ReleaseEntry = Awaited<ReturnType<typeof releaseRuns>>[number];

export async function releaseDetails(runId: string) {
  const results = await prisma.testRunResult.findMany({
    where: { runId },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    select: {
      id: true, status: true,
      testCase: { select: { title: true, sequenceNumber: true } },
      assignee: { select: { name: true, email: true } },
      linkedIssues: {
        where: openIssueStatusFilter,
        select: { id: true, key: true, url: true, summary: true, severity: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  const counts: ReleaseCounts = {};
  for (const result of results) counts[result.status] = (counts[result.status] ?? 0) + 1;
  const statusOrder: TestResultStatus[] = ["FAILED", "BLOCKED", "IN_PROGRESS", "INVALID", "SKIPPED", "PASSED"];
  const tasks = statusOrder.slice(0, -1).flatMap((status) => results.filter((result) => result.status === status));
  return { counts, tasks };
}

export async function findReleaseRun(projectCode: string, runId: string) {
  return prisma.testRun.findFirst({ where: { id: runId, project: { code: projectCode } }, select: runSelect });
}
