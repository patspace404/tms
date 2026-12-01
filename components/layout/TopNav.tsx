"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { useState, useEffect, useRef } from "react";
import { Search, User, LogOut, KeyRound, BookOpen } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CommandPalette } from "@/components/ui/CommandPalette";
import NotificationDropdown from "@/components/layout/NotificationDropdown";
import { initialsOf } from "@/lib/initials";
import { BrandTile } from "@/components/ui/BrandMark";
import styles from "./TopNav.module.css";

const NAV_LINKS = [
  { name: "Projects", href: "/projects" },
  { name: "Workspace", href: "/workspace" },
  { name: "Dashboards", href: "/dashboards" },
  { name: "Monitor", href: "/monitor" },
  { name: "API Docs", href: "/docs/api" },
];

export function TopNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const accountButton = useRef<HTMLButtonElement>(null);
  const [logoUrl, setLogoUrl] = useState<string>("");

  useEffect(() => {
    const close = () => setDropdownOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  useEffect(() => {
    if (!dropdownOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setDropdownOpen(false);
      accountButton.current?.focus();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [dropdownOpen]);

  // Pull the custom workspace logo (if any) once on mount, and update live when
  // the settings page reports a change.
  useEffect(() => {
    fetch("/api/workspace")
      .then((res) => res.ok ? res.json() : null)
      .then((data) => {
        if (typeof data?.logoUrl === "string") setLogoUrl(data.logoUrl);
      })
      .catch(() => {});

    const onUpdate = (e: Event) => {
      const url = (e as CustomEvent).detail;
      if (typeof url === "string") setLogoUrl(url);
    };
    window.addEventListener("workspace-logo-updated", onUpdate);
    return () => window.removeEventListener("workspace-logo-updated", onUpdate);
  }, []);

  // An email may arrive in the name slot; initialsOf takes it as the fallback.
  const getInitials = (name?: string | null) =>
    name?.includes("@") ? initialsOf(null, name) : initialsOf(name);

  return (
    <header className={`relative z-50 w-full shrink-0 ${styles.header}`}>
      <div data-slot="top-nav" className={styles.bar}>
        {/* Left: Logo */}
        <Link href="/projects" className={styles.brand}>
          {logoUrl ? (
            <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-primary text-primary-fg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logoUrl} alt="Workspace logo" className="h-full w-full object-cover" />
            </span>
          ) : (
            <BrandTile size={30} />
          )}
          <span className="text-[15px] font-bold tracking-[-0.01em] text-text-main">
            QMaster
          </span>
        </Link>

        {/* Center: Nav */}
        <nav aria-label="Main navigation" className={styles.nav}>
          {NAV_LINKS.map(({ name, href }) => {
            const isActive = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={name}
                href={href}
                aria-current={isActive ? "page" : undefined}

              >
                {name}
              </Link>
            );
          })}
        </nav>

        {/* Right: Search + Avatar */}
        <div data-slot="top-nav-actions" className={styles.actions}>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
            className={`flex items-center gap-[8px] rounded-[9px] px-[12px] pr-[10px] text-text-faint hover:text-text-muted ${styles.search}`}
            aria-label="Open command palette"
          >
            <Search size={18} />
            <span className="mr-auto hidden text-[13px] sm:inline">Search</span>
            <kbd className="qm-mono hidden rounded-[5px] border border-border px-[6px] py-[2px] text-[11px] sm:inline">
              ⌘K
            </kbd>
          </button>

          <ThemeToggle isCollapsed />

          <NotificationDropdown />

          <div className="relative flex items-center ml-1">
            <button
              ref={accountButton}
              type="button"
              aria-label="Account menu"
              aria-expanded={dropdownOpen}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation();
                setDropdownOpen(!dropdownOpen);
              }}
              className="flex items-center gap-1.5 rounded-full transition-all"
            >
              <div className="flex h-[30px] w-[30px] select-none items-center justify-center rounded-full bg-primary-light text-[12px] font-bold text-primary-text ring-2 ring-transparent transition-all hover:ring-border">
                {getInitials(session?.user?.name || session?.user?.email)}
              </div>
            </button>

            {dropdownOpen && (
              <div className="qm-panel absolute right-0 top-[40px] z-50 w-72 animate-fade-up py-2">
                <div className="m-2 mt-0 border-b border-border bg-surface-hover/60 px-5 py-4 rounded-xl">
                  <p className="truncate text-[15px] font-extrabold text-text-main">
                    {session?.user?.name || "User"}
                  </p>
                  <p className="mt-0.5 truncate text-[13px] font-medium text-text-muted">
                    {session?.user?.email}
                  </p>
                </div>
                <div className="px-2 py-1">
                  <Link
                    href="/profile"
                    className="flex items-center gap-3 rounded-[9px] px-4 py-2.5 text-[14px] font-semibold text-text-muted transition-colors hover:bg-surface-hover hover:text-text-main"
                  >
                    <User size={16} />
                    Profile settings
                  </Link>
                  {/* Personal, not workspace config — a token acts as this user,
                      and every user needs to be able to mint one without admin
                      rights on the workspace. */}
                  <Link
                    href="/profile/api-tokens"
                    className="flex items-center gap-3 rounded-[9px] px-4 py-2.5 text-[14px] font-semibold text-text-muted transition-colors hover:bg-surface-hover hover:text-text-main"
                  >
                    <KeyRound size={16} />
                    API tokens
                  </Link>
                  <Link
                    href="/docs/api"
                    className="flex items-center gap-3 rounded-[9px] px-4 py-2.5 text-[14px] font-semibold text-text-muted transition-colors hover:bg-surface-hover hover:text-text-main"
                  >
                    <BookOpen size={16} />
                    API documentation
                  </Link>
                </div>
                <div className="mt-1 border-t border-border/50 px-2 py-1">
                  <button
                    onClick={() => signOut({ callbackUrl: "/login" })}
                    className="flex w-full items-center gap-3 rounded-[9px] px-4 py-2.5 text-[14px] font-semibold text-danger transition-colors hover:bg-danger-soft"
                  >
                    <LogOut size={16} />
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <CommandPalette />
    </header>
  );
}

