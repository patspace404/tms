"use client";

import { useState } from "react";
import Link from "next/link";
import {
  FolderOpen,
  Grid2X2,
  LayoutList,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";

function timeAgo(dateString: string) {
  const date = new Date(dateString);
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  const intervals = [
    { label: "year", secs: 31536000 },
    { label: "month", secs: 2592000 },
    { label: "day", secs: 86400 },
    { label: "hour", secs: 3600 },
    { label: "min", secs: 60 },
  ];
  for (const { label, secs } of intervals) {
    const n = Math.floor(seconds / secs);
    if (n >= 1) return `${n} ${label}${n > 1 ? "s" : ""} ago`;
  }
  return "just now";
}

export interface ProjectData {
  id: string;
  name: string;
  code: string;
  testCasesCount: number;
  suitesCount: number;
  activeRunsCount: number;
  testRunsCount: number;
  milestonesCount: number;
  teamMembers: number;
  automationPercent: number | null;
  latestRunPassRate: number | null;
  isArchived: boolean;
  updatedAt: string;
  release: { href: string; title: string; label: string; tone: "danger" | "warning" | "success" | "neutral"; rank: number } | null;
}

type ViewMode = "list" | "grid";
type StatusFilter = "all" | "active" | "archived";
type ProjectSort = "attention" | "recent" | "name";

const releaseTone = { danger: "qm-status-fail", warning: "qm-status-block", success: "qm-status-pass", neutral: "qm-status-skip" };

function ProjectRelease({ release }: Pick<ProjectData, "release">) {
  if (!release) return <span className="text-[12px] text-text-faint">—</span>;
  return (
    <span className="block py-1">
      <span className={`${releaseTone[release.tone]} inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold`}>{release.label}</span>
      <span className="mt-0.5 block text-[12px] text-text-muted">{release.title}</span>
    </span>
  );
}

const viewModes = [
  { id: "list", label: "List", icon: LayoutList },
  { id: "grid", label: "Grid", icon: Grid2X2 },
] as const;

const projectTones = [
  "bg-primary-soft text-primary-text",
  "bg-info-soft text-info-foreground",
  "bg-success-soft text-success-foreground",
  "bg-warning-soft text-warning-foreground",
];

function ProjectName({ project, showUpdated = false }: { project: ProjectData; showUpdated?: boolean }) {
  const hash = [...project.code].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return (
    <div className="flex min-w-0 items-center gap-[11px]">
      <span aria-hidden="true" className={`grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[9px] text-[12px] font-bold ${projectTones[hash % projectTones.length]}`}>
        {project.code.slice(0, 2).toUpperCase()}
      </span>
      <div className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px] font-semibold">
          <span className="break-words">{project.name}</span>
          {project.isArchived && <span className="qm-status-skip rounded px-1.5 py-0.5 text-[11px]">Archived</span>}
        </span>
        <span className="block text-[12px] font-normal text-text-faint">
          {project.code} · {project.testCasesCount} {project.testCasesCount === 1 ? "case" : "cases"} · {project.suitesCount} {project.suitesCount === 1 ? "suite" : "suites"}{showUpdated && <> · {timeAgo(project.updatedAt)}</>}
        </span>
      </div>
    </div>
  );
}

function Health({ value }: { value: number | null }) {
  if (value === null) return <span className="text-text-faint" aria-label="No pass rate">—</span>;
  const tone = value >= 90 ? "qm-status-pass" : value >= 75 ? "qm-status-block" : "qm-status-fail";
  return <span className={`${tone} inline-flex rounded-md px-2 py-[3px] text-[12px] font-semibold tabular-nums`}>{Math.round(value)}%</span>;
}

function Automation({ value }: { value: number | null }) {
  if (value === null) return <span className="text-text-faint" aria-label="No test cases">—</span>;
  return (
    <div className="flex min-w-[78px] items-center gap-2">
      <progress aria-label="Automation coverage" className="qm-progress min-w-[36px] flex-1" max={100} value={value} />
      <span className="text-[12px] font-semibold tabular-nums text-text-muted">{Math.round(value)}%</span>
    </div>
  );
}

export function ProjectList({ initialProjects }: { initialProjects: ProjectData[] }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<ProjectSort>("attention");

  const query = searchQuery.trim().toLowerCase();
  const filtered = initialProjects.filter((project) =>
    (project.name.toLowerCase().includes(query) || project.code.toLowerCase().includes(query)) &&
    (status === "all" || project.isArchived === (status === "archived")),
  ).sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    if (sort === "attention") {
      const attention = Number(a.isArchived) - Number(b.isArchived) || (b.release?.rank ?? -1) - (a.release?.rank ?? -1);
      if (attention) return attention;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return (
    <>
      <header className="qm-page-header">
        <div>
          <h1 className="qm-page-title">Projects</h1>
          <p className="mt-1 text-[13px] text-text-muted">
            {initialProjects.length} {initialProjects.length === 1 ? "project" : "projects"} across the workspace
          </p>
        </div>
        <ButtonLink href="?create=true" size="md"><Plus size={16} aria-hidden="true" /> New project</ButtonLink>
      </header>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="qm-input flex h-[40px] min-w-0 flex-1 items-center gap-2 px-3 focus-within:border-primary sm:max-w-[300px]">
          <Search size={16} className="shrink-0 text-text-faint" aria-hidden="true" />
          <span className="sr-only">Search projects</span>
          <input
            type="search"
            placeholder="Search projects"
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-text-faint"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </label>
        <select
          aria-label="Project status"
          className="qm-input h-[40px] px-2 text-[13px]"
          value={status}
          onChange={(event) => setStatus(event.target.value as StatusFilter)}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>
        <select aria-label="Sort projects" className="qm-input h-[40px] px-2 text-[13px]" value={sort} onChange={(event) => setSort(event.target.value as ProjectSort)}>
          <option value="attention">Attention needed</option>
          <option value="recent">Recently updated</option>
          <option value="name">Name</option>
        </select>
        <div className="ml-auto inline-flex gap-[3px] rounded-[9px] border border-border bg-surface-hover p-[3px]" role="group" aria-label="Project view">
          {viewModes.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={viewMode === id}
              onClick={() => setViewMode(id)}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] font-semibold text-text-muted hover:text-text-main aria-pressed:bg-surface aria-pressed:text-primary-text aria-pressed:shadow-sm"
            >
              <Icon size={15} aria-hidden="true" />{label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="qm-empty py-10">
          <FolderOpen size={24} className="mx-auto mb-2 text-primary-text" aria-hidden="true" />
          <h2 className="text-[16px] font-semibold text-text-main">{initialProjects.length ? "No matching projects" : "No projects yet"}</h2>
          <p className="mt-1 text-[13px]">{initialProjects.length ? "Try a different search or status." : "Create a project to organize suites, cases, and test runs."}</p>
          {!initialProjects.length && <ButtonLink href="?create=true" className="mt-4" size="md"><Plus size={16} aria-hidden="true" /> New project</ButtonLink>}
        </div>
      ) : viewMode === "list" ? (
        <div className="qm-card qm-table-scroll" role="region" aria-label="Projects list" tabIndex={0}>
          <table className="w-full min-w-[700px] text-left">
            <thead className="qm-table-heading border-b border-border">
              <tr>
                {["Project", "Release readiness", "Latest run pass rate", "Automation", "Runs", "Team"].map((heading) => <th key={heading} scope="col" className="px-4 py-2.5">{heading}</th>)}
              </tr>
            </thead>
            <tbody>
              {filtered.map((project) => (
                <tr key={project.id} className="border-b border-border last:border-b-0 hover:bg-surface-hover focus-within:bg-surface-hover">
                  <th scope="row" className="w-[32%] p-[10px_14px]">
                    <Link href={`/projects/${project.code}/dashboards`} className="block rounded hover:text-primary-text">
                      <ProjectName project={project} showUpdated />
                    </Link>
                  </th>
                  <td className="w-[23%] px-4">{project.release ? <Link href={project.release.href} className="block w-fit rounded hover:underline" aria-label={`Release summary for ${project.name}`}><ProjectRelease release={project.release} /></Link> : <ProjectRelease release={null} />}</td>
                  <td className="px-4"><Health value={project.latestRunPassRate} /></td>
                  <td className="px-4"><Automation value={project.automationPercent} /></td>
                  <td className="whitespace-nowrap px-4 text-[13px] tabular-nums"><strong className="text-primary-text">{project.activeRunsCount}</strong> <span className="text-text-faint">/ {project.testRunsCount}</span></td>
                  <td className="px-4 text-[13px] tabular-nums text-text-muted">{project.teamMembers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((project) => (
            <Link href={`/projects/${project.code}/dashboards`} key={project.id} className="qm-card block p-4 hover:border-primary/30 hover:shadow-md">
              <div className="mb-4 flex items-start justify-between gap-3">
                <ProjectName project={project} />
                <Health value={project.latestRunPassRate} />
              </div>
              {project.release && <div className="mb-2"><ProjectRelease release={project.release} /></div>}
              <div className="mb-3 flex items-center gap-3">
                <span className="text-[12px] text-text-faint">Automation</span>
                <div className="min-w-0 flex-1"><Automation value={project.automationPercent} /></div>
              </div>
              <div className="flex justify-between gap-2 border-t border-border pt-3 text-[12px] text-text-muted">
                <span><strong className="text-primary-text">{project.activeRunsCount}</strong> active runs</span>
                <span className="inline-flex items-center gap-1.5"><Users size={14} aria-hidden="true" />{project.teamMembers} {project.teamMembers === 1 ? "member" : "members"}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
