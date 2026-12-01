export const dynamic = "force-dynamic";

import { prisma } from "@/lib/prisma";
import { runStats } from "@/lib/run-stats";
import { AlertTriangle } from "lucide-react";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { visibleProjectWhere } from "@/lib/project-auth";
import { releaseRuns, releaseState, releaseSummaryHref } from "@/lib/release-readiness";

import { CreateProjectModal } from "@/components/projects/CreateProjectModal";
import { ProjectList, type ProjectData } from "./ProjectList";

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  const { create } = await searchParams;
  const isCreateModalOpen = create === "true";

  let projectsWithLatestRuns: ProjectData[] = [];
  let dbError: string | null = null;

  try {
    const session = await getServerSession(authOptions);
    const scope = await visibleProjectWhere((session?.user as { id?: string } | undefined)?.id);
    const [projects, releaseEntries, automatedCasesGroup] = await Promise.all([
      prisma.project.findMany({
        where: scope,
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: {
              testCases: {
                where: { deletedAt: null }
              },
              suites: true,
              testRuns: true,
              members: true,
              milestones: true,
            },
          },
          testRuns: {
            where: { status: "ACTIVE" },
            select: { id: true },
          },
        },
      }),
      releaseRuns({ project: { ...scope, isArchived: false } }),
      prisma.testCase.groupBy({
        by: ["projectId"],
        where: { project: scope, automationStatus: "AUTOMATED", deletedAt: null },
        _count: { id: true },
      }),
    ]);
    const releasesByProject = new Map(releaseEntries.map((entry) => [entry.run.projectId, entry]));
    const automatedCasesMap = new Map(
      automatedCasesGroup.map((g) => [g.projectId, g._count.id])
    );

    projectsWithLatestRuns = await Promise.all(
      projects.map(async (project) => {
        // Get latest run
        const latestRun = await prisma.testRun.findFirst({
          where: { projectId: project.id },
          orderBy: { createdAt: "desc" },
          select: {
            results: {
              select: { status: true }
            }
          }
        });

        const latestStats = runStats(latestRun?.results);
        const testCasesCount = project._count.testCases;
        const automatedCases = automatedCasesMap.get(project.id) ?? 0;
        const release = releasesByProject.get(project.id);

        return {
          id: project.id,
          name: project.name,
          code: project.code,
          testCasesCount,
          suitesCount: project._count.suites,
          activeRunsCount: project.testRuns.length,
          testRunsCount: project._count.testRuns,
          milestonesCount: project._count.milestones,
          teamMembers: project._count.members,
          automationPercent: testCasesCount ? (automatedCases / testCasesCount) * 100 : null,
          latestRunPassRate: latestStats.judged ? latestStats.passRate : null,
          isArchived: project.isArchived,
          updatedAt: project.updatedAt.toISOString(),
          release: release ? {
            ...releaseState(release.counts), href: releaseSummaryHref(release.run), title: release.run.title,
          } : null,
        };
      }),
    );
  } catch (error) {
    console.error("Database Error:", error);
    dbError = "Projects are temporarily unavailable. Reload this page to try again.";
  }

  return (
    <main className="flex-1 w-full bg-background overflow-y-auto transition-colors">
      <div className="qm-content">
        {dbError && (
          <div role="alert" className="mb-6 p-4 bg-danger-soft border border-danger/25 rounded-lg text-danger">
            <h3 className="font-bold flex items-center">
              <AlertTriangle className="mr-2 h-5 w-5" />
              Database Error
            </h3>
            <p className="mt-2 text-sm">{dbError}</p>
          </div>
        )}

        {/* Projects List Client Component */}
        {!dbError && <ProjectList initialProjects={projectsWithLatestRuns} />}
      </div>

      {/* Modal is rendered here but only visible when isCreateModalOpen is true */}
      {isCreateModalOpen && <CreateProjectModal />}
    </main>
  );
}
