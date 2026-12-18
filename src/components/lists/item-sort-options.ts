import type { ItemSort } from "@/types/domain";
import type { SortOption } from "./list-toolbar";

export const ITEM_SORT_OPTIONS: SortOption<ItemSort>[] = [
  { value: "updated-desc", label: "Recently updated" },
  { value: "updated-asc", label: "Least recently updated" },
  { value: "created-desc", label: "Newest" },
  { value: "created-asc", label: "Oldest" },
];
