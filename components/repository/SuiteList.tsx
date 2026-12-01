"use client";

import React, { useMemo, useState } from "react";
import {
  Folder,
  FolderInput,
  ChevronsUp,
  Minus,
  ChevronDown,
  Bot,
  Clock,
  Hand,
  Tag as TagIcon,
  ListPlus,
  Trash2,
  ChevronLeft,
  ChevronRight as ChevronRightIcon,
  Check,
  ArrowUp,
  ArrowDown,
  GripVertical,
} from "lucide-react";
import { useSuiteSelection } from "@/components/providers/SuiteSelectionProvider";
import { useProjectRole } from "@/components/providers/ProjectRoleProvider";
import {
  compareCases,
  ownerLabel,
  automationLabelOf,
  type CaseSortDir,
  type CaseSortKey,
} from "@/lib/case-sort";

// priority arrow icon (high / medium / low / not set)
const getPriIcon = (pri?: string) => {
  switch ((pri || "").toUpperCase()) {
    case "HIGH":
      return { Icon: ChevronsUp, color: "var(--danger)" };
    case "MEDIUM":
      return { Icon: Minus, color: "var(--warning)" };
    case "LOW":
      return { Icon: ChevronDown, color: "var(--text-faint)" };
    default:
      return { Icon: Minus, color: "var(--text-faint)" };
  }
};

const getAutomationMeta = (tc: any) => {
  const label = automationLabelOf(tc);
  const Icon = label === "Automated" ? Bot : label === "To automate" ? Clock : Hand;
  return { Icon, label };
};

const ownerInitials = (tc: any) => {
  const src = ownerLabel(tc);
  if (!src) return "U";
  const parts = String(src).trim().split(/[\s@.]+/).filter(Boolean);
  if (parts.length >= 2)
    return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(src).substring(0, 2).toUpperCase();
};

interface SuiteListProps {
  suites: any[];
  cases: any[];
  activeSuiteId: string | null;
  projectCode: string;
  onSelectCase?: (testCase: any) => void;
  activeCaseId?: string | null;
  searchQuery?: string;
  searchScope?: "all" | "title";
  priorityFilter?: Set<string>;
  automationFilter?: Set<string>;
  // bulk handlers wired from RepositoryContent
  onBulkEdit?: () => void;
  onBulkClone?: () => void;
  onBulkRun?: () => void;
  onBulkDelete?: () => void;
}

const PAGE_SIZE = 12;

export function SuiteList({
  suites,
  cases,
  activeSuiteId,
  projectCode,
  onSelectCase,
  activeCaseId,
  searchQuery = "",
  searchScope = "all",
  priorityFilter,
  automationFilter,
  onBulkEdit,
  onBulkClone,
  onBulkRun,
  onBulkDelete,
}: SuiteListProps) {
  const { selectedCases, toggleCase, toggleSuiteCases, clearSelection } =
    useSuiteSelection();

  // Cases read in numeric order by default — the order people wrote them in.
  const [sort, setSort] = useState<{ key: CaseSortKey; dir: CaseSortDir }>({
    key: "id",
    dir: "asc",
  });
  const toggleSort = (key: CaseSortKey) =>
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" },
    );

  /**
   * A column header you can sort by. The arrow only shows on the active column
   * — or faintly on hover, so the rest of the row still reads as a header
   * rather than a bank of buttons.
   */
  const sortHeader = (label: React.ReactNode, key: CaseSortKey, extra = "", srLabel?: string) => {
    const active = sort.key === key;
    const Arrow = active && sort.dir === "desc" ? ArrowDown : ArrowUp;
    return (
      <button
        type="button"
        onClick={() => toggleSort(key)}
        aria-label={srLabel ? `Sort by ${srLabel}` : undefined}
        title={`Sort by ${srLabel ?? String(label)}`}
        aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
        className={`group flex items-center gap-[3px] rounded-[4px] transition-colors hover:text-text-main focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] ${
          active ? "text-text-main" : ""
        } ${extra}`}
      >
        {label}
        <Arrow
          size={11}
          strokeWidth={2.5}
          className={active ? "opacity-100" : "opacity-0 transition-opacity group-hover:opacity-40"}
        />
      </button>
    );
  };
  const { role } = useProjectRole();
  const [page, setPage] = useState(1);

  // Helper to get all descendant suite IDs for a given suite
  const getDescendantSuiteIds = (suiteId: string): string[] => {
    const children = suites
      .filter((s) => s.parentId === suiteId)
      .map((s) => s.id);
    return [suiteId, ...children.flatMap(getDescendantSuiteIds)];
  };

  const q = searchQuery.trim().toLowerCase();

  const displayCases = useMemo(() => {
    const hasPriority = priorityFilter && priorityFilter.size > 0;
    const hasAutomation = automationFilter && automationFilter.size > 0;

    // First, filter by suite if activeSuiteId is set
    let activeCases = cases;
    if (activeSuiteId === "unassigned") {
      activeCases = cases.filter((tc) => !tc.suiteId);
    } else if (activeSuiteId) {
      const allowedSuiteIds = new Set(getDescendantSuiteIds(activeSuiteId));
      activeCases = cases.filter((tc) => allowedSuiteIds.has(tc.suiteId));
    }

    const matched = activeCases.filter((tc) => {
      // Text search
      if (q) {
        const title = (tc.title || "").toLowerCase();
        const titleHit = title.includes(q);
        if (searchScope === "title") {
          if (!titleHit) return false;
        } else if (!titleHit) {
          const code = `${projectCode}-${tc.sequenceNumber || tc.id?.substring(0, 2)}`.toLowerCase();
          const desc = (tc.description || "").toLowerCase();
          if (!code.includes(q) && !desc.includes(q)) return false;
        }
      }
      // Advanced filters
      if (
        hasPriority &&
        !priorityFilter!.has((tc.priority || "NOT_SET").toUpperCase())
      )
        return false;
      if (
        hasAutomation &&
        !automationFilter!.has((tc.automationStatus || "MANUAL").toUpperCase())
      )
        return false;
      return true;
    });

    return [...matched].sort((a, b) => compareCases(a, b, sort.key, sort.dir));
  }, [
    cases,
    activeSuiteId,
    suites,
    q,
    projectCode,
    searchScope,
    priorityFilter,
    automationFilter,
    sort,
  ]);

  const isFiltering =
    !!q || (priorityFilter?.size || 0) > 0 || (automationFilter?.size || 0) > 0;

  // Reset to page 1 when the result set changes
  React.useEffect(() => {
    setPage(1);
  }, [activeSuiteId, q, priorityFilter, automationFilter, sort]);

  const totalPages = Math.max(1, Math.ceil(displayCases.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedCases = displayCases.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const hasSelection = selectedCases.size > 0;

  // Scoped to the visible page, so the header tick always describes the rows
  // the reader can actually see.
  const allOnPageSelected =
    pagedCases.length > 0 && pagedCases.every((c: any) => selectedCases.has(c.id));
  const someOnPageSelected =
    !allOnPageSelected && pagedCases.some((c: any) => selectedCases.has(c.id));

  // Dense table: check · priority · ID · TITLE · TAGS · AUTOMATION · OWNER
  const GRID = "30px 24px 84px minmax(140px,1fr) 136px 114px 56px";

  return (
    <div className="flex flex-col min-w-0 h-full">
      {/* bulk action bar */}
      {hasSelection && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-[9px] bg-primary-light border-b border-border shrink-0">
          <span className="text-[12.5px] font-semibold text-primary-text">
            {selectedCases.size} selected
          </span>
          <div className="flex flex-wrap gap-x-3 gap-y-2 text-[12.5px] font-medium text-primary-text">
            <button
              onClick={onBulkEdit}
              className="flex items-center gap-[5px] hover:opacity-80"
            >
              <FolderInput size={16} /> Edit
            </button>
            <button
              onClick={onBulkClone}
              className="flex items-center gap-[5px] hover:opacity-80"
            >
              <TagIcon size={16} /> Clone
            </button>
            <button
              onClick={onBulkRun}
              className="flex items-center gap-[5px] hover:opacity-80"
            >
              <ListPlus size={16} /> Add to run
            </button>
            <button
              onClick={onBulkDelete}
              className="flex items-center gap-[5px] text-danger hover:opacity-80"
            >
              <Trash2 size={16} /> Delete
            </button>
          </div>
          <div className="flex-1"></div>
          <button
            onClick={clearSelection}
            className="text-[12px] text-primary-text opacity-70 hover:opacity-100"
          >
            Clear
          </button>
        </div>
      )}

      {/* table (horizontal scroll on narrow panes so columns never clip) */}
      <div className="qm-table-scroll flex-1 min-h-0" tabIndex={0} role="region" aria-label="Test case list">
      <div className="flex h-full min-w-[692px] flex-col">
      {/* column header */}
      <div
        className="grid gap-[12px] px-[18px] py-[8px] qm-table-heading border-b border-border shrink-0"
        style={{ gridTemplateColumns: GRID }}
      >
        {/* Select-all for what is on screen. It acts on the current page, not
            the whole suite: a tick that silently reaches rows you cannot see
            makes the next click — Delete — dangerous. */}
        <div className="flex items-center">
          {role !== "VIEWER" && pagedCases.length > 0 && (
            <button
              type="button"
              onClick={() => toggleSuiteCases(pagedCases.map((c: any) => c.id))}
              aria-label={allOnPageSelected ? "Clear selection" : "Select all on this page"}
              title={
                allOnPageSelected
                  ? `Clear ${pagedCases.length} selected`
                  : `Select all ${pagedCases.length} on this page`
              }
              className="flex h-[15px] w-[15px] items-center justify-center rounded-[4px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]"
              style={{
                borderColor:
                  allOnPageSelected || someOnPageSelected
                    ? "var(--primary)"
                    : "var(--border-color)",
                background:
                  allOnPageSelected || someOnPageSelected ? "var(--primary)" : "transparent",
              }}
            >
              {allOnPageSelected && <Check size={11} className="text-white" strokeWidth={3.5} />}
              {someOnPageSelected && !allOnPageSelected && (
                <span className="h-[2px] w-[7px] rounded-full bg-white" />
              )}
            </button>
          )}
        </div>
        <div className="flex justify-center">
          {sortHeader(<ChevronsUp size={13} />, "priority", "", "priority")}
        </div>
        <div>{sortHeader("ID", "id")}</div>
        <div>{sortHeader("Title", "title")}</div>
        <div>Tags</div>
        <div>{sortHeader("Automation", "automation")}</div>
        <div className="flex justify-end">{sortHeader("Owner", "owner")}</div>
      </div>

      {/* rows */}
      <div className="flex-1 overflow-y-auto">
        {pagedCases.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 mt-4 mx-4 bg-surface rounded-[16px] border border-border border-dashed">
            <div className="w-14 h-14 bg-primary-light text-primary-text rounded-full flex items-center justify-center mb-3">
              <Folder size={28} />
            </div>
            <h3 className="text-[14px] font-bold text-text-main mb-1">
              {isFiltering ? "No matching test cases" : "No test cases found"}
            </h3>
            <p className="text-[13px] text-text-faint text-center max-w-sm">
              {isFiltering
                ? "No cases match your search filters."
                : "There are no test cases in this suite yet. Create one to get started."}
            </p>
          </div>
        ) : (
          pagedCases.map((tc) => {
            const isSelected = selectedCases.has(tc.id);
            const isActive = activeCaseId === tc.id;
            const { Icon: PriIcon, color: priColor } = getPriIcon(tc.priority);
            const { Icon: AutomationIcon, label: automationLabel } =
              getAutomationMeta(tc);

            return (
              <div
                key={tc.id}
                draggable={role !== "VIEWER"}
                onDragStart={(e) => {
                  if (role === "VIEWER") {
                    e.preventDefault();
                    return;
                  }
                  const ids =
                    selectedCases.has(tc.id) && selectedCases.size > 0
                      ? Array.from(selectedCases)
                      : [tc.id];
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData(
                    "application/x-qmaster-cases",
                    JSON.stringify(ids),
                  );
                  e.dataTransfer.setData(
                    "text/plain",
                    `cases:${JSON.stringify(ids)}`,
                  );
                }}
                onClick={() => onSelectCase && onSelectCase(tc)}
                className="group/row grid gap-[12px] px-[18px] py-[9px] items-center border-b border-border cursor-pointer transition-colors hover:bg-surface-hover/60"
                style={{
                  gridTemplateColumns: GRID,
                  background:
                    isSelected || isActive
                      ? "var(--primary-light)"
                      : undefined,
                }}
              >
                <div className="flex items-center justify-center gap-1">
                  {role !== "VIEWER" && (
                    <span
                      className="opacity-0 group-hover/row:opacity-60 cursor-grab active:cursor-grabbing text-text-faint -ml-2 shrink-0"
                      title="Drag to move case to another suite"
                    >
                      <GripVertical size={13} />
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Select ${tc.title}`}
                    aria-pressed={isSelected}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleCase(tc.id);
                    }}
                    className="w-[18px] h-[18px] rounded-[5px] flex items-center justify-center cursor-pointer transition-all"
                    style={{
                      boxShadow: isSelected
                        ? "none"
                        : "inset 0 0 0 1.5px var(--border-strong)",
                      background: isSelected
                        ? "var(--primary)"
                        : "var(--surface)",
                    }}
                  >
                    {isSelected && (
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="var(--primary-fg)"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-center">
                  <PriIcon size={18} style={{ color: priColor }} />
                </div>

                <div className="qm-mono text-[12.5px] text-text-faint tabular-nums truncate">
                  {projectCode}-{tc.sequenceNumber || tc.id.substring(0, 4)}
                </div>

                <button
                  type="button"
                  className="truncate rounded text-left text-[14px] font-medium text-text-main hover:text-primary-text"
                  title={tc.title}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelectCase?.(tc);
                  }}
                >
                  {tc.title}
                </button>

                <div className="flex gap-[5px] overflow-hidden">
                  {tc.tags?.slice(0, 2).map((t: any) => (
                    <span
                      key={t.id || t.name}
                      className="text-[11.5px] font-semibold px-[8px] py-[2px] rounded-[6px] bg-surface-hover text-text-muted whitespace-nowrap"
                    >
                      {t.name}
                    </span>
                  ))}
                  {tc.tags?.length > 2 && (
                    <span className="text-[11.5px] font-semibold px-[8px] py-[2px] rounded-[6px] bg-surface-hover text-text-muted whitespace-nowrap">
                      +{tc.tags.length - 2}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-[6px] text-[13px] text-text-muted whitespace-nowrap">
                  <AutomationIcon size={16} className="text-text-faint" />
                  {automationLabel}
                </div>

                <div className="flex justify-end">
                  <div className="w-[26px] h-[26px] rounded-full bg-primary-light text-primary-text flex items-center justify-center text-[11px] font-bold">
                    {ownerInitials(tc)}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      </div>
      </div>

      {/* footer */}
      <div className="flex items-center justify-between px-[18px] py-[13px] mt-auto shrink-0 border-t border-border">
        <span className="text-[12px] text-text-faint">
          Showing {pagedCases.length} of {displayCases.length} in this suite
        </span>
        {totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="h-[28px] w-[28px] flex items-center justify-center rounded-lg border border-border text-text-muted disabled:opacity-40 hover:bg-surface-hover"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="text-[12px] text-text-muted tabular-nums px-1">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="h-[28px] w-[28px] flex items-center justify-center rounded-lg border border-border text-text-muted disabled:opacity-40 hover:bg-surface-hover"
            >
              <ChevronRightIcon size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
