"use client";

import Link from "next/link";
import { usePathname, useParams } from "next/navigation";
import {
  Settings,
  SlidersHorizontal,
  Users,
  Shield,
  Puzzle,
  Server,
  History,
  type LucideIcon,
} from "lucide-react";

const TABS: { label: string; icon: LucideIcon; href: (c: string) => string }[] = [
  { label: "General", icon: SlidersHorizontal, href: (c: string) => `/projects/${c}/settings/general` },
  { label: "Members", icon: Users, href: (c: string) => `/projects/${c}/settings/members` },
  { label: "Access control", icon: Shield, href: (c: string) => `/projects/${c}/settings/access-control` },
  { label: "Integrations", icon: Puzzle, href: (c: string) => `/projects/${c}/settings/integrations` },
  { label: "Environments", icon: Server, href: (c: string) => `/projects/${c}/environments` },
  { label: "Activity log", icon: History, href: (c: string) => `/projects/${c}/activity` },
];

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const params = useParams();
  const code = params.code as string;

  return (
    <div className="qm-content max-w-[1120px] pb-16">
      
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <Settings size={21} className="text-text-faint" />
        <h1 className="qm-page-title">Project settings</h1>
        <span className="text-[13px] text-text-faint">· {code}</span>
      </div>

      <div className="grid gap-0 min-w-0 overflow-hidden rounded-[14px] border border-border bg-surface/65 lg:grid-cols-[194px_minmax(0,1fr)]">
        
        {/* settings nav */}
        <nav aria-label="Project settings sections" className="flex min-w-0 gap-1 overflow-x-auto border-b border-border bg-surface p-2 lg:flex-col lg:overflow-visible lg:border-r lg:border-b-0 lg:p-3">
          {TABS.map((tab) => {
            const href = tab.href(code);
            // Handle activity log differently since it's not strictly under /settings/
            const isActivity = tab.label === "Activity log";
            const active = isActivity ? pathname === href : (pathname === href || pathname.startsWith(href));
            const Icon = tab.icon;

            return (
              <Link
                key={tab.label}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2 rounded-[9px] px-2.5 py-2 whitespace-nowrap text-[13px] transition-colors ${
                  active
                    ? "bg-primary-soft text-primary-text font-semibold"
                    : "bg-transparent text-text-muted font-medium hover:bg-surface-hover hover:text-text-main"
                }`}
              >
                <Icon size={18} />
                {tab.label}
              </Link>
            );
          })}
        </nav>

        {/* content */}
        <div className="min-w-0 p-3 sm:p-5">
          {children}
        </div>

      </div>
    </div>
  );
}
