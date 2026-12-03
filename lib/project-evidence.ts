import { prisma } from "@/lib/prisma";
import { getProjectRole } from "@/lib/project-auth";

/**
 * Evidence keys written by the uploader carry the project they belong to:
 * `/api/uploads/projects/<projectId>/attachments/<uuid>.<ext>`.
 */
const PROJECT_SCOPED = /^\/api\/uploads\/projects\/([0-9a-f-]{36})\/attachments\//i;

async function readable(
  project: { code: string; accessType: string } | null,
  userId?: string | null,
) {
  if (!project) return false;
  if (project.accessType === "PUBLIC") return true;
  return Boolean(userId && (await getProjectRole(project.code, userId)));
}

export async function canReadEvidence(url: string, userId?: string | null) {
  const attachment = await prisma.attachment.findFirst({
    where: { url },
    select: { project: { select: { code: true, accessType: true } } },
  });
  if (attachment) return readable(attachment.project, userId);

  // Step-level evidence is stored inline on TestRunResult.stepResults as a
  // bare { url, name } and never gets an Attachment row — 8,491 distinct
  // images on prod are only referenced that way. Looking only in the
  // attachment table 404s every one of them, which is what broke the step
  // screenshots in the runner. The project id is already in the key, so
  // resolve it from there rather than scanning every stepResults JSON on
  // each image request.
  const scoped = PROJECT_SCOPED.exec(url);
  if (scoped) {
    return readable(
      await prisma.project.findUnique({
        where: { id: scoped[1] },
        select: { code: true, accessType: true },
      }),
      userId,
    );
  }

  const logo = await prisma.workspaceSetting.findUnique({
    where: { key: "WORKSPACE_LOGO_URL" },
    select: { value: true },
  });
  return logo?.value === url;
}
