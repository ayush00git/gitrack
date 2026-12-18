import { describe, expect, it } from "vitest";
import type { OpenPullRequest, OtherActivity, ReviewState } from "@/types/domain";
import { classifyPullRequest } from "./classify";
import { groupInbox } from "./group";

const T1 = "2026-01-01T10:00:00.000Z";
const T2 = "2026-01-02T10:00:00.000Z";
const T3 = "2026-01-03T10:00:00.000Z";

function pull(overrides: Partial<OpenPullRequest> = {}): OpenPullRequest {
  return {
    id: "PR_1",
    repo: { nameWithOwner: "octo/app", url: "https://github.com/octo/app", isArchived: false, isUnavailable: false },
    number: 1,
    title: "Fix the thing",
    url: "https://github.com/octo/app/pull/1",
    state: "OPEN",
    isDraft: false,
    createdAt: T1,
    updatedAt: T2,
    closedAt: null,
    mergedAt: null,
    isUnavailable: false,
    reviewState: "review_required",
    checks: null,
    linkedIssues: [],
    linkedIssuesCount: 0,
    mergeable: "MERGEABLE",
    changesRequestedBy: null,
    changesRequestedAt: null,
    ownActivityAt: T2,
    otherActivity: null,
    ...overrides,
  };
}

function activity(overrides: Partial<OtherActivity> = {}): OtherActivity {
  return { at: T3, by: "bob", isBot: false, kind: "comment", ...overrides };
}

const failing = { state: "FAILURE", failed: 2, total: 14 } as const;
const conflicts = { mergeable: "CONFLICTING" } as const;
const changesRequested = {
  reviewState: "changes_requested",
  changesRequestedBy: "alice",
  changesRequestedAt: T3,
} as const;
const rereview = { ...changesRequested, changesRequestedAt: T1 };
const comment = { otherActivity: activity() };

function summary(overrides: Partial<OpenPullRequest>) {
  const { group, reason, otherReasons } = classifyPullRequest(pull(overrides));
  return { group, codes: [reason.code, ...otherReasons.map((other) => other.code)], text: reason.text };
}

describe("single reasons", () => {
  it.each<[string, Partial<OpenPullRequest>, string, string, string]>([
    ["conflicts", conflicts, "needs_you", "conflicts", "Has merge conflicts"],
    ["changes requested", changesRequested, "needs_you", "changes_requested", "alice requested changes"],
    ["failing checks", { checks: failing }, "needs_you", "checks_failing", "2 of 14 checks failing"],
    [
      "changes requested, then pushed",
      rereview,
      "needs_you",
      "rereview_needed",
      "alice requested changes. You've pushed or replied since, so ask for another review.",
    ],
    ["unanswered comment", comment, "needs_you", "unanswered_activity", "bob commented after your last update"],
    [
      "unanswered review",
      { otherActivity: activity({ kind: "review" }) },
      "needs_you",
      "unanswered_activity",
      "bob reviewed after your last update",
    ],
    ["approved", { reviewState: "approved" }, "waiting", "approved", "Approved, waiting for a maintainer to merge"],
    ["review required", {}, "waiting", "awaiting_review", "Waiting for review"],
    ["no review decision", { reviewState: "none" }, "waiting", "awaiting_review", "Waiting for review"],
    ["draft", { isDraft: true }, "draft", "draft", "Not marked ready for review"],
  ])("%s", (_name, overrides, group, code, text) => {
    expect(summary(overrides)).toEqual({ group, codes: [code], text });
  });
});

describe("priority", () => {
  it.each<[string, Partial<OpenPullRequest>, string[]]>([
    ["conflicts > changes", { ...conflicts, ...changesRequested }, ["conflicts", "changes_requested"]],
    ["conflicts > checks", { ...conflicts, checks: failing }, ["conflicts", "checks_failing"]],
    ["conflicts > re-review", { ...conflicts, ...rereview }, ["conflicts", "rereview_needed"]],
    ["conflicts > comment", { ...conflicts, ...comment }, ["conflicts", "unanswered_activity"]],
    ["changes > checks", { ...changesRequested, checks: failing }, ["changes_requested", "checks_failing"]],
    [
      "changes > comment",
      { ...changesRequested, changesRequestedAt: T2, ...comment },
      ["changes_requested", "unanswered_activity"],
    ],
    ["checks > re-review", { ...rereview, checks: failing }, ["checks_failing", "rereview_needed"]],
    ["checks > comment", { checks: failing, ...comment }, ["checks_failing", "unanswered_activity"]],
    ["re-review > comment", { ...rereview, ...comment }, ["rereview_needed", "unanswered_activity"]],
    [
      "everything at once",
      { ...conflicts, ...rereview, checks: failing, ...comment },
      ["conflicts", "checks_failing", "rereview_needed", "unanswered_activity"],
    ],
  ])("%s", (_name, overrides, codes) => {
    expect(summary(overrides)).toMatchObject({ group: "needs_you", codes });
  });

  it.each<[string, Partial<OpenPullRequest>, string]>([
    ["conflicts", conflicts, "conflicts"],
    ["failing checks", { checks: failing }, "checks_failing"],
    ["a comment", comment, "unanswered_activity"],
    ["a later review", { otherActivity: activity({ kind: "review" }) }, "unanswered_activity"],
  ])("%s outranks an approval", (_name, overrides, code) => {
    expect(summary({ reviewState: "approved", ...overrides })).toMatchObject({ group: "needs_you", codes: [code] });
  });
});

describe("drafts", () => {
  it("stay in drafts and still mention every problem", () => {
    const problems = { ...conflicts, ...changesRequested, changesRequestedAt: T2, checks: failing, ...comment };
    expect(summary({ isDraft: true, ...problems })).toMatchObject({
      group: "draft",
      codes: ["draft", "conflicts", "changes_requested", "checks_failing", "unanswered_activity"],
    });
  });

  it("don't mention pending checks or approval", () => {
    const checks = { state: "PENDING", failed: 0, total: 3 } as const;
    expect(summary({ isDraft: true, reviewState: "approved", checks }).codes).toEqual(["draft"]);
  });
});

describe("checks", () => {
  it.each([
    ["FAILURE", 1, 1, "1 of 1 check failing"],
    ["ERROR", 2, 14, "2 of 14 checks failing"],
    ["FAILURE", null, null, "Checks failing"],
    ["FAILURE", 0, 5, "Checks failing"],
    ["FAILURE", null, 5, "Checks failing"],
    ["FAILURE", 1, null, "1 check failing"],
    ["FAILURE", 3, null, "3 checks failing"],
    ["FAILURE", 3, 2, "3 checks failing"],
  ] as const)("%s with %s of %s", (state, failed, total, text) => {
    expect(summary({ checks: { state, failed, total } })).toMatchObject({ group: "needs_you", text });
  });

  it.each(["PENDING", "EXPECTED"] as const)("%s leaves the PR waiting", (state) => {
    expect(summary({ checks: { state, failed: null, total: null } })).toMatchObject({
      group: "waiting",
      codes: ["awaiting_review", "checks_pending"],
    });
  });

  it("says nothing about passing checks", () => {
    expect(summary({ checks: { state: "SUCCESS", failed: 0, total: 3 } }).codes).toEqual(["awaiting_review"]);
  });
});

describe("mergeable UNKNOWN", () => {
  it.each<ReviewState>(["approved", "review_required", "none"])("adds no claim when reviewState is %s", (reviewState) => {
    const known = classifyPullRequest(pull({ reviewState, mergeable: "MERGEABLE" }));
    expect(classifyPullRequest(pull({ reviewState, mergeable: "UNKNOWN" }))).toEqual(known);
    expect(known.group).toBe("waiting");
  });
});

describe("changes requested", () => {
  it.each<[string, Partial<OpenPullRequest>, string]>([
    ["equal times are not a later push", { changesRequestedAt: T2, ownActivityAt: T2 }, "changes_requested"],
    ["no own activity", { ownActivityAt: null }, "changes_requested"],
    ["unknown request time", { changesRequestedAt: null }, "changes_requested"],
    ["one millisecond later", { changesRequestedAt: T2, ownActivityAt: "2026-01-02T10:00:00.001Z" }, "rereview_needed"],
  ])("%s", (_name, overrides, code) => {
    expect(summary({ ...changesRequested, ...overrides }).codes).toEqual([code]);
  });

  it("names nobody when the reviewer is unknown", () => {
    expect(summary({ ...changesRequested, changesRequestedBy: null }).text).toBe("Someone requested changes");
  });

  it.each([T3, null])("doesn't list the requesting review twice (requested at %s)", (changesRequestedAt) => {
    const otherActivity = activity({ by: "alice", kind: "review" });
    expect(summary({ ...changesRequested, changesRequestedAt, otherActivity }).codes).toEqual(["changes_requested"]);
  });

  it("lists a later review", () => {
    const otherActivity = activity({ kind: "review" });
    expect(summary({ ...changesRequested, changesRequestedAt: T2, otherActivity }).codes).toEqual([
      "changes_requested",
      "unanswered_activity",
    ]);
  });
});

describe("unanswered activity", () => {
  it.each<[string, string | null, string, string]>([
    ["older than the author's update", T2, T1, "waiting"],
    ["at the same moment", T2, T2, "waiting"],
    ["the same moment, written differently", T2, "2026-01-02T10:00:00Z", "waiting"],
    ["one millisecond newer", T2, "2026-01-02T10:00:00.001Z", "needs_you"],
    ["author never replied", null, T1, "needs_you"],
  ])("%s", (_name, ownActivityAt, at, group) => {
    expect(summary({ ownActivityAt, otherActivity: activity({ at }) }).group).toBe(group);
  });

  it.each<[Partial<OtherActivity>, string]>([
    [{ by: "codecov", isBot: true }, "codecov (bot) commented after your last update"],
    [{ by: "codecov[bot]", isBot: true }, "codecov (bot) commented after your last update"],
    [{ by: "codecov[bot]", isBot: false }, "codecov (bot) commented after your last update"],
    [{ by: null }, "Someone commented after your last update"],
  ])("names the author of %o", (overrides, text) => {
    expect(summary({ otherActivity: activity(overrides) }).text).toBe(text);
  });

  it("says when the author has never replied", () => {
    expect(summary({ ownActivityAt: null, ...comment }).text).toBe("bob commented, and you haven't replied yet");
  });
});

describe("groupInbox", () => {
  it("puts pull requests where only a bot spoke last after the rest of Needs you", () => {
    const bot = { otherActivity: activity({ by: "ci", isBot: true }) };
    const inbox = groupInbox([
      pull({ id: "bot-new", updatedAt: T3, ...bot }),
      pull({ id: "bot-and-conflict", updatedAt: T2, ...bot, ...conflicts }),
      pull({ id: "person", updatedAt: T1, ...comment }),
    ]);
    expect(inbox.needs_you.map(({ pullRequest }) => pullRequest.id)).toEqual(["bot-and-conflict", "person", "bot-new"]);
    expect(inbox.needs_you[2]?.reason.code).toBe("bot_activity");
  });


  it("returns empty groups for no pull requests", () => {
    expect(groupInbox([])).toEqual({ needs_you: [], waiting: [], draft: [] });
  });

  it("splits by group, newest activity first, ties by id, without changing the input", () => {
    const byGroup = { needs_you: conflicts, waiting: {}, draft: { isDraft: true } };
    const groups = ["needs_you", "waiting", "draft"] as const;
    const input = groups.flatMap((group) => [
      pull({ ...byGroup[group], id: `${group}-old`, updatedAt: T1 }),
      pull({ ...byGroup[group], id: `${group}-b`, updatedAt: T3 }),
      pull({ ...byGroup[group], id: `${group}-a`, updatedAt: T3 }),
    ]);
    const before = input.map((pr) => pr.id);
    const inbox = groupInbox(input);
    for (const group of groups) {
      expect(inbox[group].map((item) => item.pullRequest.id)).toEqual([`${group}-a`, `${group}-b`, `${group}-old`]);
    }
    expect(input.map((pr) => pr.id)).toEqual(before);
  });
});
