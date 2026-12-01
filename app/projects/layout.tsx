import { TopNav } from "@/components/layout/TopNav";

export default function ProjectsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col h-dvh w-full overflow-hidden bg-background transition-colors">
      <TopNav />
      <div className="min-h-0 flex-1 flex flex-col overflow-hidden w-full">
        {children}
      </div>
    </div>
  );
}
