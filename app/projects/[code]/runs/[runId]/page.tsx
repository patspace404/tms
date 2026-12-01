export const dynamic = "force-dynamic";

import { prisma } from "@/lib/prisma";
import RunExecutionClient from "@/components/runs/RunExecutionClient";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { getProjectRole } from "@/lib/project-auth";
import { TestResultStatus } from "@prisma/client";

export default async function RunExecutionPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string; runId: string }>;
  searchParams: Promise<{ status?: string; result?: string }>;
}) {
  const [{ code, runId }, filters, session] = await Promise.all([params, searchParams, getServerSession(authOptions)]);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  const role = userId ? await getProjectRole(code, userId) : null;
  if (!role) return notFound();

  const project = await prisma.project.findUnique({
    where: { code },
    select: { id: true, accessType: true },
  });

  if (!project) return notFound();

  const run = await prisma.testRun.findFirst({
    where: { id: runId, projectId: project.id },
    include: {
      environment: true,
      milestone: true,
      author: { select: { id: true, name: true, email: true } },
      results: {
        include: {
          testCase: {
            include: { steps: true },
          },
          assignee: { select: { id: true, name: true, email: true } },
          executedBy: { select: { id: true, name: true, email: true } },
          linkedIssues: { orderBy: { createdAt: "desc" } },
          attachments: true,
        },
      },
    },
  });

  if (!run) return notFound();
  const initialStatus = typeof filters.status === "string" && Object.values(TestResultStatus).includes(filters.status as TestResultStatus)
    ? filters.status : null;
  const initialResult = run.results.find(({ id }) => id === filters.result)?.id ?? null;

  const suites = await prisma.testSuite.findMany({
    where: { projectId: project.id },
    orderBy: { position: "asc" },
  });

  return (
    <RunExecutionClient
      key={`${runId}:${initialStatus ?? ""}:${initialResult ?? ""}`}
      run={run}
      suites={suites}
      projectCode={code}
      runId={runId}
      initialStatus={initialStatus}
      initialResult={initialResult}
      canSharePublicly={role !== "VIEWER" && project.accessType === "PUBLIC"}
    />
  );
}
