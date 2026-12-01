"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Sun, Moon } from "lucide-react";
import { cn } from "@/lib/utils";

// The saved theme is available only after hydration.
const subscribeToMount = () => () => {};
const getMounted = () => true;
const getServerMounted = () => false;

export function ThemeToggle({ isCollapsed }: { isCollapsed?: boolean }) {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribeToMount, getMounted, getServerMounted);
  const isDark = theme === "dark";

  if (!mounted) {
    return <div className="h-10" />; // Placeholder
  }

  return (
    <button
      type="button"
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={cn(
        "flex items-center bg-surface-hover border border-border p-1 rounded-lg relative cursor-pointer mx-auto transition-colors shadow-sm",
        isCollapsed ? "w-10 justify-center" : "w-[100px]",
      )}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      {!isCollapsed && (
        <span className="contents" aria-hidden="true">
          {/* Active indicator bubble */}
          <span
            className={cn(
              "absolute w-[calc(50%-4px)] h-[calc(100%-8px)] top-1 bg-surface border border-border/50 rounded-md shadow-sm transition-all duration-300 z-0",
              isDark ? "left-[calc(50%)]" : "left-1",
            )}
          />

          <span className="flex-1 flex justify-center items-center py-1 z-10">
            <Sun
              size={14}
              className={cn(
                "transition-colors",
                !isDark ? "text-text-main" : "text-text-muted",
              )}
            />
          </span>
          <span className="flex-1 flex justify-center items-center py-1 z-10">
            <Moon
              size={14}
              className={cn(
                "transition-colors",
                isDark ? "text-text-main" : "text-text-muted",
              )}
            />
          </span>
        </span>
      )}

      {isCollapsed && (
        <span className="flex justify-center items-center p-1" aria-hidden="true">
          {isDark ? (
            <Moon size={16} className="text-white" />
          ) : (
            <Sun size={16} className="text-primary-text" />
          )}
        </span>
      )}
    </button>
  );
}
