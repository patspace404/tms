"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronDown, Filter } from "lucide-react";
import styles from "./dashboard.module.css";

type DashboardFiltersProps = {
  projects: Array<{ code: string; name: string }>;
  selectedProject: string;
  timeframe: number;
};

const timeframes = [7, 14, 30, 60, 90];

export function DashboardFilters({
  projects,
  selectedProject,
  timeframe,
}: DashboardFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const updateFilter = (key: "project" | "timeframe", value: string) => {
    const params = new URLSearchParams(searchParams.toString());

    if (!value || (key === "timeframe" && value === "30")) {
      params.delete(key);
    } else {
      params.set(key, value);
    }

    const query = params.toString();
    router.push(query ? `/dashboards?${query}` : "/dashboards");
  };

  return (
    <div className={styles.filters}>
      <label className={styles.filter}>
        <Filter size={17} aria-hidden="true" />
        <span className="sr-only">Project filter</span>
        <select
          value={selectedProject}
          onChange={(event) => updateFilter("project", event.target.value)}
        >
          <option value="">All projects</option>
          {projects.map((project) => (
            <option key={project.code} value={project.code}>
              {project.name}
            </option>
          ))}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </label>

      <label className={styles.filter}>
        <CalendarDays size={17} aria-hidden="true" />
        <span className="sr-only">Date range</span>
        <select
          value={String(timeframe)}
          onChange={(event) => updateFilter("timeframe", event.target.value)}
        >
          {timeframes.map((days) => (
            <option key={days} value={days}>
              Last {days} days
            </option>
          ))}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </label>
    </div>
  );
}
