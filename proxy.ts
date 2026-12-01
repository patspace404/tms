import { getToken } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";
import { getProjectRole } from "@/lib/project-auth";
import { prisma } from "@/lib/prisma";
import { canReadEvidence } from "@/lib/project-evidence";

function notFound() {
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function proxy(request: NextRequest) {
  let parts: string[];
  try {
    parts = request.nextUrl.pathname.split("/").slice(1).map(decodeURIComponent);
  } catch {
    return notFound();
  }
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET || "super-secret-default-key-for-dev" });
  const userId = typeof token?.id === "string" ? token.id : null;
  const [, resource, identifier] = parts;

  if (parts[0] === "uploads") {
    if (!await canReadEvidence(`/${parts.join("/")}`, userId)) return notFound();
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  if (parts[0] === "reports") {
    if (!resource) return notFound();
    const run = await prisma.testRun.findUnique({
      where: { id: resource },
      select: { project: { select: { code: true, accessType: true } } },
    });
    if (!run) return notFound();
    if (run.project.accessType === "PRIVATE" && (!userId || !await getProjectRole(run.project.code, userId))) return notFound();
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  if (!userId) {
    if (parts[0] === "api") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const login = new URL("/login", request.url);
    login.searchParams.set("callbackUrl", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }

  if (parts[0] === "projects" && resource) {
    if (!await getProjectRole(resource, userId)) return NextResponse.redirect(new URL("/projects", request.url));
    const routeId = parts[3];
    const where = { id: routeId, project: { code: resource } };
    if (routeId && routeId !== "create" && identifier === "runs" && !await prisma.testRun.findFirst({ where, select: { id: true } })) return notFound();
    if (routeId && routeId !== "create" && identifier === "plans" && !await prisma.testPlan.findFirst({ where, select: { id: true } })) return notFound();
    if (routeId && routeId !== "create" && identifier === "cases" && !await prisma.testCase.findFirst({ where, select: { id: true } })) return notFound();
    return NextResponse.next();
  }
  if (parts[0] !== "api" || !identifier) return NextResponse.next();

  let code: string | undefined;
  let entityType: string | undefined;
  let entityId: string | undefined;
  if (resource === "projects") {
    const legacy = identifier === "by-code" && parts[3] && parts[4] === "runs";
    code = legacy ? parts[3] : identifier;
    [entityType, entityId] = legacy ? [] : parts.slice(3, 5);
    if (parts.length === 3) {
      const project = await prisma.project.findFirst({
        where: { OR: [{ id: code }, { code }] }, select: { code: true },
      });
      if (!project) return notFound();
      code = project.code;
    }
  }
  if (resource === "runs") {
    const run = await prisma.testRun.findUnique({ where: { id: identifier }, select: { project: { select: { code: true } } } });
    if (!run) return notFound();
    code = run.project.code;
  }
  if (resource === "cases") {
    const testCase = await prisma.testCase.findUnique({ where: { id: identifier }, select: { project: { select: { code: true } } } });
    if (!testCase) return notFound();
    code = testCase.project.code;
  }
  if (!code) return NextResponse.next();

  const role = await getProjectRole(code, userId);
  if (!role) return notFound();
  const read = request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS";
  const adminOnly = resource === "projects" && (
    ["settings", "integrations", "members", "invitations", "groups"].includes(entityType || "") ||
    (parts.length === 3 && !read)
  );
  if ((!read && role === "VIEWER") || (adminOnly && !read && role !== "ADMIN")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Nested identifiers must belong to the project named in the request.
  const project = { code };
  const where = { id: entityId, project };
  if (entityId) {
    const select = { id: true } as const;
    const exists = {
      cases: () => prisma.testCase.findFirst({ where, select }),
      runs: () => prisma.testRun.findFirst({ where, select }),
      suites: () => prisma.testSuite.findFirst({ where, select }),
      plans: () => prisma.testPlan.findFirst({ where, select }),
      pipelines: () => prisma.pipelineSchedule.findFirst({ where, select }),
      milestones: () => prisma.milestone.findFirst({ where, select }),
      environments: () => prisma.environment.findFirst({ where, select }),
      "shared-steps": () => prisma.sharedStep.findFirst({ where, select }),
    }[entityType || ""];
    const bulkCaseAction = entityType === "cases" && parts.length === 5 && ["bulk", "bulk-clone", "bulk-update"].includes(entityId);
    if (exists && !bulkCaseAction && !await exists()) return notFound();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/", "/dashboards/:path*", "/projects/:path*", "/workspace/:path*",
    "/settings/:path*", "/profile/:path*", "/docs/:path*", "/monitor/:path*",
    "/api/monitor/:path*", "/api/projects/:path*", "/api/runs/:path*",
    "/api/cases/:path*", "/api/workspace/:path*", "/api/profile/:path*", "/api/search",
    "/reports/:path*", "/uploads/:path*",
  ],
};
