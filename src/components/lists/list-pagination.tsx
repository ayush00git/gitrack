"use client";

import { Pagination } from "@primer/react";
import { pluralize } from "@/lib/format";
import { FilterLink } from "./filter-link";
import type { ListNavigation, ListQuery } from "./use-list-navigation";

interface ListPaginationProps<Query extends ListQuery> {
  page: number;
  pageSize: number;
  total: number;
  noun: string;
  nounPlural?: string;
  navigation: ListNavigation<Query>;
}

export function ListPagination<Query extends ListQuery>({
  page,
  pageSize,
  total,
  noun,
  nounPlural,
  navigation,
}: ListPaginationProps<Query>) {
  const pageCount = Math.ceil(total / pageSize);
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    <div className="mt-4 text-center text-xs text-fg-muted">
      <p>
        {pageCount > 1 && `${first.toLocaleString("en")}–${last.toLocaleString("en")} of `}
        {pluralize(total, noun, nounPlural)}
      </p>
      {pageCount > 1 && (
        <Pagination
          pageCount={pageCount}
          currentPage={page}
          showPages={{ narrow: false, regular: true, wide: true }}
          renderPage={({ key, number, href, ...props }) =>
            href ? (
              <FilterLink key={key} {...props} navigation={navigation} change={{ page: number } as Partial<Query>} />
            ) : (
              <span key={key} {...props} />
            )
          }
        />
      )}
    </div>
  );
}
