import { ProjectTabs } from "@/components/layout/ProjectTabs";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { getProjectRole } from "@/lib/project-auth";
import { ProjectRoleProvider } from "@/components/providers/ProjectRoleProvider";
import { redirect } from "next/navigation";

export default async function ProjectCodeLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    redirect("/login");
  }

  const role = await getProjectRole(code, (session.user as any).id);

  if (!role) redirect("/projects");
  const isSystemAdmin = (session.user as any).role === "ADMIN";

  return (
    <ProjectRoleProvider role={role} isSystemAdmin={isSystemAdmin}>
      <div className="flex min-h-0 flex-col flex-1 w-full overflow-hidden bg-background transition-colors">
        <ProjectTabs projectCode={code} />
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto w-full">
          {children}
        </div>
      </div>
    </ProjectRoleProvider>
  );
}
