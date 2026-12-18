import type { Paginated } from "@/types/domain";

/** The number of the page after this one, or undefined at the end of the list. */
export function getNextPage({ page, pageSize, total }: Pick<Paginated<unknown>, "page" | "pageSize" | "total">) {
  return page * pageSize < total ? page + 1 : undefined;
}
