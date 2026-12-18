"use client";

import Link from "next/link";
import type { ListNavigation, ListQuery } from "./use-list-navigation";

interface FilterLinkProps<Query extends ListQuery>
  extends Omit<React.ComponentProps<typeof Link>, "href" | "onNavigate" | "prefetch"> {
  navigation: ListNavigation<Query>;
  change: Partial<Query>;
}

/** A real link to the changed filters. Plain clicks go through the list's navigation, so it can show progress. */
export function FilterLink<Query extends ListQuery>({ navigation, change, ...props }: FilterLinkProps<Query>) {
  return (
    <Link
      {...props}
      href={navigation.hrefFor(change)}
      prefetch={false}
      onNavigate={(event) => {
        event.preventDefault();
        navigation.navigate(change);
      }}
    />
  );
}
