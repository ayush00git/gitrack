import { expect, it } from "vitest";
import { getNextPage } from "./pages";

it("ends at the last page", () => {
  expect(getNextPage({ page: 1, pageSize: 25, total: 26 })).toBe(2);
  expect(getNextPage({ page: 2, pageSize: 25, total: 26 })).toBeUndefined();
  expect(getNextPage({ page: 1, pageSize: 25, total: 25 })).toBeUndefined();
  expect(getNextPage({ page: 1, pageSize: 25, total: 0 })).toBeUndefined();
});
