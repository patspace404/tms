import { prisma } from "@/lib/prisma";
import { getProjectRole } from "@/lib/project-auth";

export async function canReadEvidence(url: string, userId?: string | null) {
  const attachment = await prisma.attachment.findFirst({
    where: { url },
    select: { project: { select: { code: true, accessType: true } } },
  });
  if (attachment) {
    return attachment.project.accessType === "PUBLIC" ||
      Boolean(userId && await getProjectRole(attachment.project.code, userId));
  }

  const logo = await prisma.workspaceSetting.findUnique({
    where: { key: "WORKSPACE_LOGO_URL" },
    select: { value: true },
  });
  return logo?.value === url;
}
