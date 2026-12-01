import { getServerSession } from "next-auth/next";
import { ExternalLink, Flag, LockKeyhole } from "lucide-react";
import { notFound } from "next/navigation";
import { ReleaseBadge, ReleaseTasks, releaseStatusLabels } from "@/components/dashboards/ReleaseReadiness";
import { CopyReleaseLink } from "@/components/dashboards/CopyReleaseLink";
import { ButtonLink } from "@/components/ui/Button";
import { authOptions } from "@/lib/auth";
import { getProjectRole } from "@/lib/project-auth";
import { evidenceUrl, findReleaseRun, releaseDetails, releaseRunHref } from "@/lib/release-readiness";

export default async function ReleaseSummaryPage({ params }: { params: Promise<{ code: string; runId: string }> }) {
  const [{ code, runId }, session] = await Promise.all([params, getServerSession(authOptions)]);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId || !await getProjectRole(code, userId)) notFound();
  const run = await findReleaseRun(code, runId);
  if (!run) notFound();

  const { counts, tasks } = await releaseDetails(run.id);
  const report = evidenceUrl(run.reportUrl);
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const updated = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });

  return (
    <main className="qm-content max-w-[1100px]">
      <header className="qm-page-header">
        <div>
          <p className="flex items-center gap-2 text-[13px] font-semibold text-primary-text"><Flag size={16} aria-hidden="true" /> {run.project.name} · Release summary</p>
          <h1 className="qm-page-title mt-1">{run.title}</h1>
          <p className="mt-1 text-[13px] text-text-muted">{run.milestone?.title || "No milestone"} · {run.environment?.title || "No environment"}</p>
        </div>
        <CopyReleaseLink />
      </header>

      <section className="qm-card mb-4 p-4 sm:p-5" style={{ backgroundImage: "var(--accent-plot)" }} aria-labelledby="summary-results">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="summary-results" className="mb-2 text-[17px] font-semibold">Test results</h2>
            {run.status === "ABORTED" ? <span className="qm-status-skip rounded-md px-2 py-1 text-[12px] font-semibold">Run aborted</span> : <ReleaseBadge counts={counts} />}
            <p className="mt-2 text-[12px] text-text-muted">{total} results · Run updated {updated.format(run.updatedAt)} ICT</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={releaseRunHref(run)} size="sm" variant="secondary">Open test run</ButtonLink>
            {report && (
              <ButtonLink href={report} size="sm" target="_blank" rel="noopener noreferrer">
                Playwright report <ExternalLink size={14} aria-hidden="true" />
              </ButtonLink>
            )}
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {Object.entries(releaseStatusLabels).map(([status, label]) => (
            <div key={status} className="rounded-lg border border-border bg-surface px-3 py-2">
              <dt className="text-[12px] text-text-muted">{label}</dt>
              <dd className="text-[22px] font-semibold tabular-nums">{counts[status as keyof typeof counts] ?? 0}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="qm-card p-4 sm:p-5" aria-labelledby="summary-tasks">
        <h2 id="summary-tasks" className="mb-2 text-[17px] font-semibold">Checks to review</h2>
        {total ? <ReleaseTasks run={run} tasks={tasks} /> : <p className="text-[13px] text-text-muted">This run has no test results yet.</p>}
      </section>
      <p className="mt-3 flex items-center gap-1.5 text-[12px] text-text-muted"><LockKeyhole size={14} aria-hidden="true" /> Only signed-in users with access to this project can open this summary.</p>
    </main>
  );
}
