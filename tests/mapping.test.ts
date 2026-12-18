import { describe, expect, it } from "vitest";
import { makePull, makeRepo, person } from "./support/fake-github";
import type { OpenPullRequestNode } from "@/lib/github/types";
import { toOpenPullRequestRow, toPullRequestRow } from "@/lib/sync/mapping";

const VIEWER_ID = 1;
const me = person("me", VIEWER_ID);
const reviewer = person("reviewer", 2);
const bot = { __typename: "Bot", login: "ci" };
const at = (day: number) => `2026-03-${String(day).padStart(2, "0")}T00:00:00Z`;

const map = (overrides: Partial<OpenPullRequestNode>) =>
  toOpenPullRequestRow(makePull(makeRepo("acme/app"), 1, overrides), VIEWER_ID);

const opinions = (...nodes: ["APPROVED" | "CHANGES_REQUESTED" | "DISMISSED", number, string?][]) => ({
  nodes: nodes.map(([state, day, login = "reviewer"]) => ({ state, submittedAt: at(day), author: person(login, 2) })),
});
const commit = (day: number, user: number | null, name = "Someone") => ({
  commit: { committedDate: at(day), author: { name, user: user === null ? null : { databaseId: user } } },
});
const thread = (...comments: [day: number, author: typeof me, state?: "PENDING"][]) => ({
  comments: {
    nodes: comments.map(([day, author, state]) => ({
      state: state ?? ("SUBMITTED" as const),
      createdAt: at(day),
      publishedAt: state ? null : at(day),
      author,
    })),
  },
});

describe("review state", () => {
  it("follows GitHub's decision when there is one", () => {
    expect(map({ reviewDecision: "REVIEW_REQUIRED", latestOpinionatedReviews: opinions(["APPROVED", 1]) }).reviewState).toBe("review_required");
    expect(map({ reviewDecision: "APPROVED" }).reviewState).toBe("approved");
  });

  it("falls back to the latest reviews, where a change request wins", () => {
    expect(map({}).reviewState).toBe("none");
    expect(map({ latestOpinionatedReviews: opinions(["APPROVED", 1]) }).reviewState).toBe("approved");
    expect(map({ latestOpinionatedReviews: opinions(["DISMISSED", 1]) }).reviewState).toBe("none");
    const row = map({ latestOpinionatedReviews: opinions(["CHANGES_REQUESTED", 2, "ann"], ["CHANGES_REQUESTED", 5, "bob"], ["APPROVED", 9]) });
    expect(row).toMatchObject({ reviewState: "changes_requested", changesRequestedBy: "bob", changesRequestedAt: new Date(at(5)) });
  });

  it("leaves the review state out for a closed PR without a decision", () => {
    expect(toPullRequestRow(makePull(makeRepo("acme/app"), 1, { state: "MERGED" })).reviewState).toBeUndefined();
    expect(map({ state: "CLOSED" }).reviewState).toBeUndefined();
  });
});

describe("other people's activity", () => {
  it("is the newest comment, review or inline comment", () => {
    const row = map({
      comments: { nodes: [{ createdAt: at(1), author: reviewer }, { createdAt: at(9), author: me }] },
      reviews: { nodes: [{ state: "COMMENTED", submittedAt: at(2), author: reviewer }] },
      reviewThreads: { nodes: [thread([3, reviewer], [4, me])] },
    });
    expect(row).toMatchObject({
      otherActivityAt: new Date(at(3)),
      otherActivityBy: "reviewer",
      otherActivityIsBot: false,
      otherActivityKind: "review",
      ownActivityAt: new Date(at(9)),
    });
  });

  it("leaves out approvals, so an earlier comment isn't hidden", () => {
    const row = map({
      comments: { nodes: [{ createdAt: at(1), author: reviewer }] },
      reviews: { nodes: [{ state: "APPROVED", submittedAt: at(5), author: reviewer }] },
    });
    expect(row).toMatchObject({ otherActivityAt: new Date(at(1)), otherActivityKind: "comment" });
    expect(map({ reviews: { nodes: [{ state: "APPROVED", submittedAt: at(5), author: reviewer }] } }).otherActivityAt).toBeNull();
  });

  it("counts inline comments that came with an approval", () => {
    const row = map({
      reviews: { nodes: [{ state: "APPROVED", submittedAt: at(5), author: reviewer }] },
      reviewThreads: { nodes: [thread([5, reviewer])] },
    });
    expect(row).toMatchObject({ otherActivityAt: new Date(at(5)), otherActivityKind: "review" });
  });

  it("ignores unsent drafts", () => {
    const row = map({
      reviews: { nodes: [{ state: "PENDING", submittedAt: null, author: reviewer }] },
      reviewThreads: { nodes: [thread([5, reviewer, "PENDING"])] },
    });
    expect(row.otherActivityAt).toBeNull();
  });

  it("recognises bots and deleted accounts", () => {
    expect(map({ comments: { nodes: [{ createdAt: at(1), author: bot }] } })).toMatchObject({ otherActivityBy: "ci", otherActivityIsBot: true });
    expect(map({ comments: { nodes: [{ createdAt: at(1), author: person("x[bot]", 3) }] } }).otherActivityIsBot).toBe(true);
    expect(map({ comments: { nodes: [{ createdAt: at(1), author: null }] } })).toMatchObject({ otherActivityBy: null, otherActivityIsBot: false });
  });

  it("tells people apart by account id, not by login", () => {
    const row = map({ comments: { nodes: [{ createdAt: at(1), author: person("me", 99) }, { createdAt: at(2), author: person("old-name", VIEWER_ID) }] } });
    expect(row).toMatchObject({ otherActivityAt: new Date(at(1)), ownActivityAt: new Date(at(2)) });
  });
});

describe("the author's own activity", () => {
  it("uses the author's commits, not those of others or bots", () => {
    const row = map({ commits: { nodes: [commit(3, VIEWER_ID), commit(5, 2), commit(6, null, "format[bot]")] } });
    expect(row.ownActivityAt).toEqual(new Date(at(3)));
    expect(map({ commits: { nodes: [commit(4, null)] } }).ownActivityAt).toEqual(new Date(at(4)));
  });

  it("caps commit dates from a wrong clock, and uses force pushes", () => {
    expect(map({ updatedAt: at(10), commits: { nodes: [commit(20, VIEWER_ID)] } }).ownActivityAt).toEqual(new Date(at(10)));
    const pushed = { nodes: [{ createdAt: at(8), actor: me }, { createdAt: at(9), actor: reviewer }] };
    expect(map({ commits: { nodes: [commit(1, VIEWER_ID)] }, timelineItems: pushed }).ownActivityAt).toEqual(new Date(at(8)));
  });

  it("doesn't count opening the PR", () => {
    expect(map({}).ownActivityAt).toBeNull();
  });
});

describe("checks", () => {
  const rollup = (contexts: NonNullable<NonNullable<NonNullable<OpenPullRequestNode["headCommit"]>["nodes"]>[number]>["commit"]["statusCheckRollup"]) => ({
    headCommit: { nodes: [{ commit: { statusCheckRollup: contexts } }] },
  });

  it("adds up check runs and commit statuses", () => {
    const row = map(
      rollup({
        state: "FAILURE",
        contexts: {
          checkRunCountsByState: [{ state: "SUCCESS", count: 5 }, { state: "TIMED_OUT", count: 1 }],
          statusContextCountsByState: [{ state: "ERROR", count: 2 }],
        },
      }),
    );
    expect(row).toMatchObject({ checksState: "FAILURE", checksFailed: 3, checksTotal: 8 });
  });

  it("copes with no checks and with missing counts", () => {
    expect(map({})).toMatchObject({ checksState: null, checksTotal: null });
    expect(map(rollup({ state: "PENDING", contexts: null }))).toMatchObject({ checksState: "PENDING", checksFailed: null });
  });
});

it("survives parts that GitHub failed to return", () => {
  const row = map({ closingIssuesReferences: null, reviews: null, comments: { nodes: [null] }, latestOpinionatedReviews: null });
  expect(row).toMatchObject({ linkedIssues: [], linkedIssuesCount: 0, reviewState: "none" });
});
