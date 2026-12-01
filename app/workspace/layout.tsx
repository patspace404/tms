import { TopNav } from "@/components/layout/TopNav";
import { WorkspaceTabs } from "@/components/layout/WorkspaceTabs";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col h-dvh w-full overflow-hidden bg-background text-text-main transition-colors">
      <TopNav />
      <WorkspaceTabs />
      <main className="min-h-0 flex-1 flex flex-col overflow-y-auto bg-background transition-colors">
        {children}
      </main>
    </div>
  );
}
