import { describe, expect, it } from "vitest";
import {
  changeQuery,
  MAX_SEARCH_LENGTH,
  normalizeSearch,
  parseIssueQuery,
  parsePullRequestQuery,
  parseRepoQuery,
  toQueryString,
  toUrlSearchParams,
} from "./url-state";

const pulls = (text: string) => parsePullRequestQuery(new URLSearchParams(text));
const issues = (text: string) => parseIssueQuery(new URLSearchParams(text));
const repos = (text: string) => parseRepoQuery(new URLSearchParams(text));

const DEFAULTS = { state: "OPEN", search: undefined, repo: undefined, sort: "updated-desc", page: 1 };

describe("parsing", () => {
  it("defaults to open items, most recently updated first", () => {
    expect(pulls("")).toEqual(DEFAULTS);
    expect(issues("")).toEqual(DEFAULTS);
    expect(repos("")).toEqual({ search: undefined, sort: "activity-desc", page: 1 });
  });

  it("reads every param", () => {
    expect(pulls("state=merged&repo=owner/name&q=fix+bug&sort=created-asc&page=2")).toEqual({
      state: "MERGED",
      repo: "owner/name",
      search: "fix bug",
      sort: "created-asc",
      page: 2,
    });
    expect(repos("q=web&sort=name-asc&page=3")).toEqual({ search: "web", sort: "name-asc", page: 3 });
  });

  it("falls back to defaults for invalid values", () => {
    expect(pulls("state=nope&repo=not-a-repo&sort=random&page=-1&q=%20")).toEqual(DEFAULTS);
    expect(issues("state=merged").state).toBe("OPEN");
    expect(repos("sort=updated-desc").sort).toBe("activity-desc");
  });

  it.each(["0", "1.5", "1e3", "abc", "", "9999999", "-2", " 2"])("treats page=%s as page 1", (page) => {
    expect(pulls(new URLSearchParams({ page }).toString()).page).toBe(1);
  });

  it("ignores repeated params", () => {
    expect(pulls("state=merged&state=closed&q=a&q=b&page=2&page=3")).toEqual(DEFAULTS);
  });

  it.each(["a/b/c", "/name", "owner/", "owner/na me", "owner/<b>", `o/${"x".repeat(200)}`])("rejects repo %s", (repo) => {
    expect(pulls(new URLSearchParams({ repo }).toString()).repo).toBeUndefined();
  });

  it("reads Next.js page params the same way", () => {
    const params = toUrlSearchParams({ state: ["merged", "closed"], q: "text", repo: undefined });
    expect(parsePullRequestQuery(params)).toEqual({ ...DEFAULTS, search: "text" });
  });
});

describe("normalizeSearch", () => {
  it("trims, and drops control characters", () => {
    expect(normalizeSearch("  fix\u0000 bug \n")).toBe("fix  bug");
    expect(normalizeSearch("\u0000")).toBeUndefined();
  });

  it("caps the length without splitting a character", () => {
    expect(normalizeSearch("a".repeat(500))).toHaveLength(MAX_SEARCH_LENGTH);
    expect(normalizeSearch("😀".repeat(500))).toBe("😀".repeat(MAX_SEARCH_LENGTH));
  });
});

describe("toQueryString", () => {
  it("leaves defaults out", () => {
    expect(toQueryString(pulls(""))).toBe("");
    expect(toQueryString(repos(""))).toBe("");
  });

  it("is readable and survives a round trip", () => {
    const query = pulls("page=2&sort=created-asc&q=a%26b+c&repo=owner/name&state=merged");
    const text = toQueryString(query);
    expect(text).toBe("?state=merged&repo=owner/name&q=a%26b+c&sort=created-asc&page=2");
    expect(pulls(text)).toEqual(query);
  });

  it("round-trips repository filters", () => {
    const query = repos("q=100%25&sort=open-desc&page=4");
    expect(repos(toQueryString(query))).toEqual(query);
  });
});

describe("changeQuery", () => {
  const query = pulls("state=merged&q=text&page=5");

  it("goes back to page 1 when a filter changes", () => {
    expect(changeQuery(query, { state: "CLOSED" })).toEqual({ ...query, state: "CLOSED", page: 1 });
    expect(changeQuery(query, { search: undefined }).page).toBe(1);
  });

  it("keeps the filters when the page changes", () => {
    expect(changeQuery(query, { page: 6 })).toEqual({ ...query, page: 6 });
  });
});
