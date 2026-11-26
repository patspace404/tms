export const dynamic = "force-dynamic";

import { prisma } from "@/lib/prisma";
import { runStats } from "@/lib/run-stats";
import { TestRunsList } from "./TestRunsList";
import { Activity, PlayCircle, CheckCircle2, AlertCircle } from "lucide-react";

export default async function RunsPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  let runs: any[] = [];
  try {
    const project = await prisma.project.findUnique({
      where: { code },
      include: {
        testRuns: {
          orderBy: { createdAt: "desc" },
          include: {
            results: true,
            author: { select: { name: true, email: true } },
            environment: { select: { title: true } },
          },
        },
      },
    });
    runs = project?.testRuns || [];
  } catch (error) {
    console.warn("Database connection failed. Falling back to empty state.");
  }

  const totalRuns = runs.length;
  const activeRuns = runs.filter((r) => r.status === "ACTIVE").length;

  let totalTests = 0;
  let totalCompleted = 0;
  let totalPassed = 0;
  let totalFailed = 0;

  // Every run's results pooled, then counted once. The pass and fail rates
  // used to divide by the total including cases nobody had opened yet, so a
  // project that had barely started reported a terrible pass rate.
  const pooled = runStats(runs.flatMap((run: any) => run.results ?? []));
  totalTests = pooled.total;
  totalCompleted = pooled.decided;
  totalPassed = pooled.passed;
  totalFailed = pooled.failed;

  const completionRate = pooled.completionPercent.toFixed(1);
  const passRate = pooled.passRate.toFixed(1);
  const failRate =
    pooled.judged > 0 ? ((totalFailed / pooled.judged) * 100).toFixed(1) : "0.0";

  const serializedRuns = runs.map((run) => ({
    ...run,
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
  }));

  return (
    <div className="flex flex-col flex-1 bg-bg transition-colors min-h-0 overflow-hidden">
      <TestRunsList initialRuns={serializedRuns} code={code} />
    </div>
  );
}
