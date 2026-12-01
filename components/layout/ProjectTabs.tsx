"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useProjectRole } from "@/components/providers/ProjectRoleProvider";
import { Settings, ChevronDown, Folders } from "lucide-react";

export function ProjectTabs({ projectCode }: { projectCode: string }) {
  const pathname = usePathname();
  const { role, isSystemAdmin } = useProjectRole();
  const [configOpen, setConfigOpen] = useState(false);
  const configRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (configRef.current && !configRef.current.contains(e.target as Node)) {
        setConfigOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const base = `/projects/${projectCode}`;
  const tabs = [
    { name: "Dashboards", href: `${base}/dashboards`, match: "/dashboards" },
    { name: "Repository", href: `${base}/repository`, match: "/repository" },
    { name: "Test Plans", href: `${base}/plans`, match: "/plans" },
    { name: "Test Runs", href: `${base}/runs`, match: "/runs" },
    { name: "Milestones", href: `${base}/milestones`, match: "/milestones" },
    { name: "Automation", href: `${base}/automation`, match: "/automation" },
  ];

  const configItems = [
    { name: "Settings", href: `${base}/settings` },
    { name: "Integrations", href: `${base}/settings/integrations` },
    { name: "Audit Logs", href: `${base}/activity` },
    { name: "Shared Steps", href: `${base}/shared-steps` },
    { name: "Environments", href: `${base}/environments` },
    { name: "Trash", href: `${base}/trash` },
  ];

  const isActive = (match: string) =>
    pathname === `${base}${match}` || pathname.startsWith(`${base}${match}/`);

  const configActive = configItems.some(
    (c) => pathname === c.href || pathname.startsWith(`${c.href}/`),
  );

  return (
    <div className="flex items-center gap-[8px] px-[12px] sm:gap-[18px] sm:px-[22px] bg-surface border-b border-border antialiased w-full text-[14px]">
      <div className="flex items-center gap-[7px] py-[8px] shrink-0">
        <Folders size={16} className="hidden text-primary-text sm:block" aria-hidden="true" />
        <span className="rounded-md bg-surface-hover px-2 py-1 font-semibold text-[12px] tracking-[-0.01em] text-text-main">
          {projectCode}
        </span>
      </div>

      <div className="w-px h-[18px] bg-border shrink-0"></div>

      <nav aria-label="Project sections" className="flex gap-[2px] flex-1 min-w-0 overflow-x-auto items-end [scrollbar-width:thin]">
        {tabs.map((t) => {
          const active = isActive(t.match);
          return (
            <Link
              key={t.name}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "pt-[11px] px-[12px] pb-[9px] text-[13px] whitespace-nowrap transition-colors mb-[-1px]",
                active
                  ? "font-semibold text-primary-text border-b-2 border-[var(--chart-accent)]"
                  : "font-medium text-text-muted hover:text-text-main border-b-2 border-transparent",
              )}
            >
              {t.name}
            </Link>
          );
        })}
      </nav>

      {/* Config overflow */}
      {(role === "ADMIN" || isSystemAdmin) && (
        <div className="relative shrink-0" ref={configRef}>
          <button
            type="button"
            aria-label="Project settings"
            aria-expanded={configOpen}
            onClick={() => setConfigOpen((o) => !o)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setConfigOpen(false);
            }}
            className={cn(
              "flex items-center gap-1.5 px-[11px] py-[5px] rounded-[9px] text-[12.5px] font-semibold border transition-all duration-200",
              configActive || configOpen
                ? "bg-primary-light text-primary-text border-primary/30"
                : "bg-surface text-text-muted border-transparent hover:text-text-main hover:bg-surface-hover hover:border-border",
            )}
          >
            <Settings size={15} />
            <span className="hidden sm:inline">Settings</span>
            <ChevronDown size={13} className="hidden sm:block" aria-hidden="true" />
          </button>

          {configOpen && (
            <div className="absolute right-0 mt-1.5 w-48 bg-surface border border-border shadow-md rounded-[11px] py-1 z-[100] overflow-hidden animate-fade-up">
              {configItems.map((c) => {
                const active =
                  pathname === c.href || pathname.startsWith(`${c.href}/`);
                return (
                  <Link
                    key={c.name}
                    href={c.href}
                    aria-current={pathname === c.href ? "page" : undefined}
                    onClick={() => setConfigOpen(false)}
                    className={cn(
                      "block px-[14px] py-[8px] text-[13px] transition-colors",
                      active
                        ? "bg-primary-soft text-primary-text font-semibold"
                        : "text-text-main font-medium hover:bg-surface-hover",
                    )}
                  >
                    {c.name}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
