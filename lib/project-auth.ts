import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import type { Prisma, ProjectRole } from "@prisma/client";

type ProjectActor = { role: string; workspaceRole?: { permissions: unknown } | null };

export function hasWorkspaceProjectAccess(actor: ProjectActor) {
  return actor.role === "ADMIN" || hasPermission(actor, "prj-owner");
}

export function resolveProjectRole({
  active, workspaceAdmin, memberRole, inGroup, accessType,
}: {
  active: boolean;
  workspaceAdmin: boolean;
  memberRole?: ProjectRole | null;
  inGroup: boolean;
  accessType: "PUBLIC" | "PRIVATE";
}): ProjectRole | null {
  if (!active) return null;
  if (workspaceAdmin) return "ADMIN";
  if (memberRole) return memberRole;
  return inGroup || accessType === "PUBLIC" ? "VIEWER" : null;
}

function projectActor(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, isActive: true, workspaceRole: { select: { permissions: true } } },
  });
}

export async function visibleProjectWhere(userId?: string): Promise<Prisma.ProjectWhereInput> {
  const actor = userId ? await projectActor(userId) : null;
  if (!actor?.isActive || !userId) return { id: { in: [] } };
  if (hasWorkspaceProjectAccess(actor)) return {};
  return {
    OR: [
      { accessType: "PUBLIC" },
      { members: { some: { userId } } },
      { groups: { some: { members: { some: { id: userId } } } } },
    ],
  };
}

export async function getProjectRole(projectCode: string, userId: string): Promise<ProjectRole | null> {
  const actor = await projectActor(userId);
  if (!actor?.isActive) return null;
  const workspaceAdmin = hasWorkspaceProjectAccess(actor);
  const project = await prisma.project.findUnique({
    where: { code: projectCode },
    select: {
      accessType: true,
      members: { where: { userId }, select: { role: true }, take: 1 },
      groups: { where: { members: { some: { id: userId } } }, select: { id: true }, take: 1 },
    },
  });
  if (!project) return null;
  return resolveProjectRole({
    active: actor.isActive,
    workspaceAdmin,
    memberRole: project.members[0]?.role,
    inGroup: project.groups.length > 0,
    accessType: project.accessType,
  });
}

export async function requireProjectRole(projectCode: string, userId: string, allowedRoles: ProjectRole[]): Promise<boolean> {
  const role = await getProjectRole(projectCode, userId);
  return role !== null && allowedRoles.includes(role);
}
