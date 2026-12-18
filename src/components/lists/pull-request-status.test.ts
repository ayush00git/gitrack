import { describe, expect, it } from "vitest";
import type { ChecksState } from "@/types/domain";
import { checksVisual, reviewVisual } from "./pull-request-status";

const checks = (state: ChecksState, failed: number | null = null, total: number | null = null) => ({
  state,
  failed,
  total,
});

describe("checksVisual", () => {
  it("says nothing without checks, or when the PR isn't open", () => {
    expect(checksVisual({ state: "OPEN", checks: null })).toBeNull();
    expect(checksVisual({ state: "MERGED", checks: checks("SUCCESS") })).toBeNull();
  });

  it("counts failures only when the counts are known", () => {
    expect(checksVisual({ state: "OPEN", checks: checks("FAILURE", 2, 14) })?.label).toBe("2 of 14 checks failing");
    expect(checksVisual({ state: "OPEN", checks: checks("ERROR") })?.label).toBe("Checks failing");
    expect(checksVisual({ state: "OPEN", checks: checks("FAILURE", 0, 14) })?.label).toBe("Checks failing");
  });

  it("shows waiting checks as running", () => {
    expect(checksVisual({ state: "OPEN", checks: checks("PENDING") })?.label).toBe("Checks running");
    expect(checksVisual({ state: "OPEN", checks: checks("EXPECTED") })?.label).toBe("Checks running");
  });
});

describe("reviewVisual", () => {
  it("keeps a decision after merge, but not a missing one", () => {
    expect(reviewVisual({ state: "MERGED", reviewState: "approved" })?.label).toBe("Approved");
    expect(reviewVisual({ state: "MERGED", reviewState: "review_required" })).toBeNull();
    expect(reviewVisual({ state: "OPEN", reviewState: "review_required" })?.label).toBe("Review required");
  });
});
