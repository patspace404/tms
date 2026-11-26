import { describe, expect, it } from "vitest";

import { runStats } from "@/lib/run-stats";

const make = (counts: Record<string, number>) =>
  Object.entries(counts).flatMap(([status, n]) =>
    Array.from({ length: n }, () => ({ status })),
  );

describe("runStats", () => {
  it("treats an empty run as 0% rather than dividing by zero", () => {
    const s = runStats([]);
    expect(s.completionPercent).toBe(0);
    expect(s.passRate).toBe(0);
    expect(s.isFullyDecided).toBe(false);
  });

  it("counts skipped as decided, so a finished run reaches 100%", () => {
    // Real numbers from STSD "[BO] Test Sprint 1", which sat at 98% forever
    // because its three skipped cases were treated as untested.
    const s = runStats(make({ PASSED: 170, FAILED: 3, BLOCKED: 15, SKIPPED: 3 }));

    expect(s.total).toBe(191);
    expect(s.decided).toBe(191);
    expect(s.completionPercent).toBe(100);
    expect(s.isFullyDecided).toBe(true);
    expect(s.passRate).toBe(89); // 170 / 191
  });

  it("counts invalid as decided, but keeps it out of the pass rate", () => {
    // An invalid case says the test was written wrong, not that the build is
    // broken. The run is finished, and the eight cases that did test something
    // all passed, so the build's pass rate is 100 — not 80.
    const s = runStats(make({ PASSED: 8, INVALID: 2 }));

    expect(s.decided).toBe(10);
    expect(s.judged).toBe(8);
    expect(s.completionPercent).toBe(100);
    expect(s.passRate).toBe(100);
  });

  it("reports 0 rather than NaN when every case was invalid", () => {
    const s = runStats(make({ INVALID: 4 }));
    expect(s.judged).toBe(0);
    expect(s.passRate).toBe(0);
    expect(s.completionPercent).toBe(100);
  });

  it("still counts blocked and skipped against the pass rate", () => {
    // Only INVALID is excused. Blocked and skipped are facts about this run of
    // the software, so they stay in the denominator as they always have.
    const s = runStats(make({ PASSED: 6, BLOCKED: 2, SKIPPED: 2 }));
    expect(s.judged).toBe(10);
    expect(s.passRate).toBe(60);
  });

  it("leaves IN_PROGRESS out — those really are untested", () => {
    // STSD "Master Data": 528 cases, 15 decided.
    const s = runStats(make({ PASSED: 12, FAILED: 2, BLOCKED: 1, IN_PROGRESS: 513 }));

    expect(s.untested).toBe(513);
    expect(s.completionPercent).toBe(3);
    expect(s.isFullyDecided).toBe(false);
    expect(s.passRate).toBe(80); // 12 / 15 decided
  });

  it("reports every bucket so a card's counts can add up to the total", () => {
    const s = runStats(make({ PASSED: 1, FAILED: 2, BLOCKED: 3, SKIPPED: 4, INVALID: 5, IN_PROGRESS: 6 }));
    expect(s.passed + s.failed + s.blocked + s.skipped + s.invalid + s.untested).toBe(s.total);
    expect(s.total).toBe(21);
  });

  it("survives a missing results list", () => {
    expect(runStats(undefined).total).toBe(0);
    expect(runStats(null).isFullyDecided).toBe(false);
  });
});

describe("the invalid rule, on real prod numbers", () => {
  // PTTEP "WPB Role - Automated (working)" on 2026-11-26, the run that showed
  // this up: ten cases had been marked invalid and were still dragging the
  // figure down everywhere except the run's own page.
  const PTTEP = { PASSED: 298, FAILED: 11, BLOCKED: 42, INVALID: 10 };

  it("reports 85%, not the 83% that counting invalid gave", () => {
    const s = runStats(make(PTTEP));

    expect(s.total).toBe(361);
    expect(s.judged).toBe(351);
    expect(s.passRate).toBe(85);
    // What every dashboard was doing before: passed over everything decided.
    expect(Math.round((s.passed / s.decided) * 100)).toBe(83);
  });

  it("still shows all 361 cases as accounted for", () => {
    // Invalid leaves the pass rate but not the run: the completion figure and
    // the bar on the runs board must still add up to the whole run.
    const s = runStats(make(PTTEP));
    expect(s.completionPercent).toBe(100);
    expect(s.passed + s.failed + s.blocked + s.skipped + s.invalid).toBe(s.total);
  });
});
