import { describe, expect, it } from "vitest";
import { formatRelativeTime, pluralize } from "./format";

const now = Date.parse("2026-01-31T12:00:00Z");
const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();

describe("formatRelativeTime", () => {
  it.each([
    [5, "just now"],
    [60 * 5, "5 minutes ago"],
    [3_600 * 3, "3 hours ago"],
    [86_400, "yesterday"],
    [86_400 * 40, "last month"],
    [86_400 * 800, "2 years ago"],
    [-180, "in 3 minutes"],
  ])("formats %i seconds ago as %s", (seconds, expected) => {
    expect(formatRelativeTime(ago(seconds), now)).toBe(expected);
  });
});

describe("pluralize", () => {
  it("handles one, many and large counts", () => {
    expect(pluralize(1, "check")).toBe("1 check");
    expect(pluralize(0, "check")).toBe("0 checks");
    expect(pluralize(1234, "repository", "repositories")).toBe("1,234 repositories");
  });
});
