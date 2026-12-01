import Link from "next/link";
import { ArrowRight, ClipboardCheck, ExternalLink, Flag } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import {
  evidenceUrl, releaseRunHref, releaseState, releaseSummaryHref,
  type ReleaseEntry, type releaseDetails,
} from "@/lib/release-readiness";

const toneClass = {
  danger: "qm-status-fail",
  warning: "qm-status-block",
  success: "qm-status-pass",
  neutral: "qm-status-skip",
};
const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

export const releaseStatusLabels = {
  PASSED: "Passed", FAILED: "Failed", BLOCKED: "Blocked",
  IN_PROGRESS: "Untested", INVALID: "Invalid", SKIPPED: "Skipped",
} as const;

function Context({ run }: Pick<ReleaseEntry, "run">) {
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-text-muted">
      <span>{run.milestone?.title || "No milestone"}</span>
      <span aria-hidden="true">·</span>
      <span>{run.environment?.title || "No environment"}</span>
      {run.milestone?.dueDate && <span className="text-text-faint">· Due {dateLabel.format(run.milestone.dueDate)}</span>}
    </p>
  );
}

export function ReleaseBadge({ counts }: Pick<ReleaseEntry, "counts">) {
  const state = releaseState(counts);
  return <span className={`${toneClass[state.tone]} inline-flex rounded-md px-2 py-1 text-[11.5px] font-semibold`}>{state.label}</span>;
}

function CountLinks({ run, counts }: ReleaseEntry) {
  const statuses = ["FAILED", "BLOCKED", "IN_PROGRESS", "INVALID", "SKIPPED"] as const;
  const present = statuses.filter((status) => counts[status]);
  return present.length ? (
    <div className="flex flex-wrap items-center gap-1.5">
      {present.map((status) => (
        <Link key={status} className="rounded-md border border-border bg-surface px-2 py-1 text-[12px] font-semibold text-text-main hover:border-primary hover:text-primary-text" href={releaseRunHref(run, { status })}>
          {counts[status]} {releaseStatusLabels[status].toLowerCase()}
        </Link>
      ))}
    </div>
  ) : <span className="text-[12px] text-text-muted">{counts.PASSED ? `${counts.PASSED} passed` : "Waiting for the first result"}</span>;
}

export function WorkspaceReleaseReadiness({ entries }: { entries: ReleaseEntry[] }) {
  const ranked = [...entries].sort((a, b) => releaseState(b.counts).rank - releaseState(a.counts).rank || b.run.updatedAt.getTime() - a.run.updatedAt.getTime());
  const needsAttention = ranked.filter(({ counts }) => releaseState(counts).rank >= 2).length;
  const visible = ranked.slice(0, 4);
  return (
    <section aria-labelledby="release-readiness-title" className="qm-card mb-4" style={{ backgroundImage: "var(--accent-plot)" }}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[9px] bg-primary-soft text-primary-text"><Flag size={17} aria-hidden="true" /></span>
          <div>
            <h2 id="release-readiness-title" className="text-[18px] font-semibold leading-tight">Release readiness</h2>
            <p className="mt-0.5 text-[12px] text-text-muted">Most recent active run for each project, or its latest completed run</p>
          </div>
        </div>
        {ranked.length > 0 && <span className="rounded-md border border-border bg-surface px-2 py-1 text-[12px] font-semibold text-text-main">{needsAttention} {needsAttention === 1 ? "release needs" : "releases need"} review</span>}
      </div>
      {visible.length ? (
        <ul className="divide-y divide-border">
          {visible.map(({ run, counts }) => (
            <li key={run.id} className="grid items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(130px,0.55fr)_minmax(145px,0.85fr)_auto] sm:px-5">
              <div className="min-w-0">
                <Link className="break-words text-[14px] font-semibold hover:text-primary-text" href={releaseSummaryHref(run)}>{run.project.name} <span className="text-text-faint">/</span> {run.title}</Link>
                <Context run={run} />
              </div>
              <div><ReleaseBadge counts={counts} /></div>
              <CountLinks run={run} counts={counts} />
              <ButtonLink size="sm" variant={visible.length === 1 ? "primary" : "secondary"} className="w-fit" href={releaseSummaryHref(run)} aria-label={`View release for ${run.project.name}`}>View release <ArrowRight size={14} aria-hidden="true" /></ButtonLink>
            </li>
          ))}
        </ul>
      ) : <p className="px-5 py-5 text-[13px] text-text-muted">No active or completed runs in these projects.</p>}
      {ranked.length > visible.length && <Link className="block border-t border-border px-5 py-2.5 text-[12px] font-semibold text-primary-text hover:underline" href="/projects">See all projects by attention needed</Link>}
    </section>
  );
}

export function ReleaseTasks({ run, tasks }: { run: ReleaseEntry["run"]; tasks: Awaited<ReturnType<typeof releaseDetails>>["tasks"] }) {
  if (!tasks.length) return <p className="text-[13px] text-text-muted">No failed, blocked, untested or exception results in this run.</p>;
  return (
    <ul className="divide-y divide-border">
      {tasks.map((task) => (
        <li key={task.id} className="grid items-start gap-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_110px_150px]">
          <div className="min-w-0">
            <Link className="break-words text-[13px] font-semibold hover:text-primary-text" href={releaseRunHref(run, { result: task.id })}>
              <span className="mr-2 font-mono text-[11px] text-text-faint">{run.project.code}-{task.testCase.sequenceNumber}</span>{task.testCase.title}
            </Link>
            {task.linkedIssues.map((issue) => {
              const url = evidenceUrl(issue.url);
              return url ? (
                <a key={issue.id} className="mt-0.5 flex w-fit items-center gap-1.5 text-[12px] text-primary-text hover:underline" href={url} target="_blank" rel="noopener noreferrer">{issue.key} · {issue.summary}<ExternalLink size={12} aria-hidden="true" /></a>
              ) : <span key={issue.id} className="block text-[12px] text-text-muted">{issue.key} · {issue.summary}</span>;
            })}
          </div>
          <span className={`${task.status === "FAILED" ? toneClass.danger : task.status === "BLOCKED" ? toneClass.warning : toneClass.neutral} w-fit rounded-md px-2 py-1 text-[11px] font-semibold`}>{releaseStatusLabels[task.status]}</span>
          <span className="min-w-0 break-words text-[12px] text-text-muted">{task.assignee?.name || task.assignee?.email || "Unassigned"}</span>
        </li>
      ))}
    </ul>
  );
}

export function ProjectReleaseReadiness({ run, counts, tasks }: ReleaseEntry & Pick<Awaited<ReturnType<typeof releaseDetails>>, "tasks">) {
  const report = evidenceUrl(run.reportUrl);
  return (
    <section className="qm-card mb-4 p-4 sm:p-5" style={{ backgroundImage: "var(--accent-plot)" }} aria-labelledby="project-release-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <h2 id="project-release-title" className="text-[13px] font-semibold text-primary-text">Release readiness</h2>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[20px] font-semibold tracking-tight">{run.title}</h3>
            <ReleaseBadge counts={counts} />
          </div>
          <Context run={run} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {report && <a className="inline-flex min-h-[32px] items-center gap-1.5 text-[12.5px] font-semibold text-primary-text hover:underline" href={report} target="_blank" rel="noopener noreferrer">Playwright report <ExternalLink size={13} aria-hidden="true" /></a>}
          <ButtonLink href={releaseSummaryHref(run)} size="sm"><ClipboardCheck size={15} aria-hidden="true" /> Release summary</ButtonLink>
        </div>
      </div>
      <div className="mt-3 border-t border-border pt-3">
        <CountLinks run={run} counts={counts} />
        {tasks.length > 0 && (
          <>
            <h4 className="mt-3 text-[12px] font-semibold text-text-muted">Checks to review</h4>
            <ReleaseTasks run={run} tasks={tasks.slice(0, 3)} />
            {tasks.length > 3 && <Link className="text-[12px] font-semibold text-primary-text hover:underline" href={releaseSummaryHref(run)}>View all {tasks.length} checks</Link>}
          </>
        )}
      </div>
    </section>
  );
}
