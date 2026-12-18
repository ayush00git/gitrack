"use client";

import { RepoIcon, TriangleDownIcon, XIcon } from "@primer/octicons-react";
import { Button, IconButton, SelectPanel } from "@primer/react";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";

/** Primer's advice: render only the visible rows above this many. */
const VIRTUALIZE_ABOVE = 100;

interface RepoFilterProps {
  repo: string | undefined;
  onChange: (repo: string | undefined) => void;
}

export function RepoFilter({ repo, onChange }: RepoFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const anchorRef = useRef<HTMLButtonElement>(null);
  const names = useQuery({
    queryKey: queryKeys.repoNames,
    queryFn: ({ signal }) => apiFetch<string[]>("/api/repositories/names", { signal }),
    enabled: isOpen,
  });

  const items = useMemo(() => {
    const text = filter.trim().toLowerCase();
    return (names.data ?? [])
      .filter((name) => name.toLowerCase().includes(text))
      .map((name) => ({ id: name.toLowerCase(), text: name }));
  }, [names.data, filter]);

  // The URL may spell the name in another case, and works before the names load.
  const selected = repo ? { id: repo.toLowerCase(), text: repo } : undefined;

  let message: React.ComponentProps<typeof SelectPanel>["message"];
  if (names.isError && !names.data) {
    message = {
      variant: "error",
      title: "Repositories didn't load",
      body: names.error.message,
      action: <Button onClick={() => void names.refetch()}>Try again</Button>,
    };
  } else if (names.data && items.length === 0) {
    message = filter.trim()
      ? { variant: "empty", title: "No matching repositories", body: "Check the spelling or try a shorter name." }
      : { variant: "empty", title: "No repositories yet", body: "Repositories you contribute to are listed here." };
  }

  return (
    <div className="flex min-w-0 items-center gap-1">
      <SelectPanel
        title="Filter by repository"
        placeholderText="Find a repository"
        open={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open);
          if (!open) setFilter("");
        }}
        anchorRef={anchorRef}
        renderAnchor={(props) => (
          <Button {...props} leadingVisual={RepoIcon} trailingAction={TriangleDownIcon}>
            <span className="sr-only">Repository: </span>
            <span className="inline-block max-w-40 truncate align-bottom sm:max-w-60">{repo ?? "All repositories"}</span>
          </Button>
        )}
        items={items}
        selected={selected}
        onSelectedChange={(item: { text?: string } | undefined) => onChange(item?.text)}
        filterValue={filter}
        onFilterChange={setFilter}
        loading={names.isLoading}
        message={message}
        virtualized={(names.data?.length ?? 0) > VIRTUALIZE_ABOVE}
        width="medium"
        height="medium"
      />
      {repo && (
        <IconButton
          icon={XIcon}
          variant="invisible"
          aria-label="Clear repository filter"
          onClick={() => {
            onChange(undefined);
            // This button is about to disappear.
            anchorRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
