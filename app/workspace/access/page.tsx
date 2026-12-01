import Link from "next/link";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import { getSessionUser } from "@/lib/api-auth";
import { canManageWorkspace } from "@/lib/permissions";
import { hasWorkspaceProjectAccess, resolveProjectRole, visibleProjectWhere } from "@/lib/project-auth";
import { prisma } from "@/lib/prisma";

export default async function WorkspaceAccessPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const [actor, { project: requestedCode }] = await Promise.all([getSessionUser(), searchParams]);
  if (!actor || !canManageWorkspace(actor)) {
    return <p className="qm-empty m-5" role="alert">Only workspace administrators can review project access.</p>;
  }

  const scope = await visibleProjectWhere(actor.id);
  const projects = await prisma.project.findMany({
    where: scope,
    orderBy: [{ isArchived: "asc" }, { name: "asc" }],
    select: { code: true, name: true, accessType: true },
  });
  const selected = projects.find(({ code }) => code === requestedCode) ?? projects[0];
  const project = selected ? await prisma.project.findFirst({
    where: { ...scope, code: selected.code },
    select: {
      code: true, accessType: true, name: true,
      members: { select: { userId: true, role: true } },
      groups: { select: { id: true, title: true, members: { select: { id: true } } } },
    },
  }) : null;
  const users = project ? await prisma.user.findMany({
    where: { isActive: true },
    select: { id: true, name: true, email: true, role: true, workspaceRole: { select: { permissions: true } } },
    orderBy: [{ name: "asc" }, { email: "asc" }],
  }) : [];
  const direct = new Map(project?.members.map(({ userId, role }) => [userId, role]));
  const groupsByUser = new Map<string, string[]>();
  for (const group of project?.groups ?? []) {
    for (const { id } of group.members) {
      const titles = groupsByUser.get(id) ?? [];
      titles.push(group.title);
      groupsByUser.set(id, titles);
    }
  }
  const rows = project ? users.flatMap((user) => {
    const groups = groupsByUser.get(user.id) ?? [];
    const workspaceAdmin = hasWorkspaceProjectAccess(user);
    const memberRole = direct.get(user.id);
    const role = resolveProjectRole({ active: true, workspaceAdmin, memberRole, inGroup: groups.length > 0, accessType: project.accessType });
    if (!role) return [];
    const source = workspaceAdmin ? "Workspace administrator" : memberRole ? "Direct membership" : groups.length ? groups.join(", ") : "Workspace-wide access";
    return [{ id: user.id, name: user.name || user.email, email: user.email, role, source }];
  }) : [];

  return (
    <main className="qm-content max-w-[1180px]">
      <header className="qm-page-header">
        <div>
          <h1 className="qm-page-title">Project access</h1>
          <p className="mt-1 text-[13px] text-text-muted">See who can open a project and what grants their access.</p>
        </div>
        <Link className="text-[13px] font-semibold text-primary-text hover:underline" href="/workspace">Workspace users</Link>
      </header>

      {project ? (
        <>
          <form className="mb-4 flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-text-muted">
              Project
              <select name="project" className="qm-input h-10 min-w-[170px] px-3 text-[13px] text-text-main" defaultValue={project.code}>
                {projects.map(({ code, name }) => <option key={code} value={code}>{name} ({code})</option>)}
              </select>
            </label>
            <button className="qm-input h-10 px-3 text-[13px] font-semibold text-primary-text hover:border-primary" type="submit">View access</button>
          </form>

          <section className="qm-card" aria-labelledby="project-access-name">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
              <div>
                <h2 id="project-access-name" className="text-[16px] font-semibold">{project.name}</h2>
                <p className="mt-0.5 text-[12px] text-text-muted">{rows.length} {rows.length === 1 ? "active member has access" : "active members have access"}</p>
              </div>
              <div className="flex items-center gap-3 text-[12px] font-semibold">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-primary-soft px-2 py-1 text-primary-text">
                  {project.accessType === "PRIVATE" ? <LockKeyhole size={14} aria-hidden="true" /> : <ShieldCheck size={14} aria-hidden="true" />}
                  {project.accessType === "PRIVATE" ? "Private" : "Public to workspace"}
                </span>
                {rows.some(({ id, role }) => id === actor.id && role === "ADMIN") && (
                  <Link className="text-primary-text hover:underline" href={`/projects/${project.code}/settings/access-control`}>Manage access</Link>
                )}
              </div>
            </div>

            <div className="qm-table-scroll" role="region" aria-label="Project access table" tabIndex={0}>
              <table className="w-full min-w-[520px] text-left">
                <thead className="qm-table-heading border-b border-border">
                  <tr>{["Member", "Effective project role", "Granted by"].map((title) => <th key={title} scope="col" className="px-4 py-2.5">{title}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <th scope="row" className="px-4 py-2.5 text-[13px] font-semibold">{row.name}<span className="block text-[12px] font-normal text-text-muted">{row.email}</span></th>
                      <td className="px-4 py-2.5 text-[13px] capitalize">{row.role.toLowerCase()}</td>
                      <td className="px-4 py-2.5 text-[13px] text-text-muted">{row.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!rows.length && <p className="p-4 text-[13px] text-text-muted">No active users have access.</p>}
          </section>
        </>
      ) : (
        <p className="qm-empty">There are no accessible projects to review.</p>
      )}
    </main>
  );
}
