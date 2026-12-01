import { NextResponse } from "next/server";
import { authenticateApiRequest, isAuthFailure } from "@/lib/api-token";
import { getProjectRole } from "@/lib/project-auth";
import { prisma } from "@/lib/prisma";

export async function guardPlaywrightRun(request: Request, runId: string) {
  const run = await prisma.testRun.findUnique({
    where: { id: runId },
    select: { project: { select: { code: true, accessType: true } } },
  });
  if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  if (run.project.accessType === "PUBLIC") return null;

  const actor = await authenticateApiRequest(request);
  if (isAuthFailure(actor)) return NextResponse.json({ error: "A project editor API token is required" }, { status: 401 });
  const role = await getProjectRole(run.project.code, actor.userId);
  if (!role || role === "VIEWER") return NextResponse.json({ error: "Run not found" }, { status: 404 });
  return null;
}
