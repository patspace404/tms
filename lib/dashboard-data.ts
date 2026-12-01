import type { Prisma } from "@prisma/client";

const bangkokDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" });

export function dashboardDateKey(date: Date) {
  return bangkokDate.format(date);
}

export function dashboardCalendarDays(now: Date, duration: number) {
  const midnight = new Date(`${dashboardDateKey(now)}T00:00:00+07:00`);
  return Array.from({ length: duration }, (_, offset) =>
    new Date(midnight.getTime() - (duration - 1 - offset) * 86_400_000),
  );
}

export const openIssueStatusFilter = {
  OR: [
    { status: null },
    { status: { notIn: ["closed", "done", "resolved", "fixed"], mode: "insensitive" } },
  ],
} satisfies Prisma.LinkedIssueWhereInput;
