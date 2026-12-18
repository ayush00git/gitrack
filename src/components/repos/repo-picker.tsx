"use client";

import { RepoIcon, SearchIcon, SyncIcon } from "@primer/octicons-react";
import { Button, Select, Spinner, TextInput } from "@primer/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useStartSync } from "@/components/sync/use-start-sync";
import { EmptyState, ErrorState } from "@/components/ui/page-states";
import { PageTitle } from "@/components/ui/page-title";
import { apiFetch } from "@/lib/api/client";
import { pluralize } from "@/lib/format";
import { queryKeys } from "@/lib/query/keys";
import { filterRepos, type RepoOrder } from "@/lib/repos/filter-repos";
import { stagger } from "@/lib/stagger";
import { useSyncStatus } from "@/lib/sync/use-sync-status";
import type { ContributedRepo } from "@/types/domain";
import { RepoCard } from "./repo-card";
import { RepoGrid, RepoGridSkeleton } from "./repo-grid";

const REFRESH_AFTER_MS = 10 * 60_000;

/** Every repo the user contributed to. Only the ticked ones are loaded and shown elsewhere. */
export function RepoPicker({ login }: { login: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const sync = useSyncStatus();
  const startSync = useStartSync();
  const { mutate: start } = startSync;
  const repos = useQuery({
    queryKey: queryKeys.contributedRepos,
    queryFn: ({ signal }) => apiFetch<ContributedRepo[]>("/api/repositories", { signal }),
  });

  const [search, setSearch] = useState("");
  const [order, setOrder] = useState<RepoOrder>("recent");
  /** What the user ticked or unticked here, on top of the saved choice. */
  const [changes, setChanges] = useState<ReadonlyMap<string, boolean>>(new Map());

  // The list can be older than what the user did on GitHub since.
  const isStale =
    sync.data?.status === "idle" &&
    sync.data.discoveredAt !== null &&
    sync.dataUpdatedAt - Date.parse(sync.data.discoveredAt) > REFRESH_AFTER_MS;
  useEffect(() => {
    if (isStale) start("discover");
  }, [isStale, start]);

  const all = useMemo(() => repos.data ?? [], [repos.data]);
  const deferredSearch = useDeferredValue(search);
  const shown = useMemo(() => filterRepos(all, deferredSearch, order), [all, deferredSearch, order]);
  const isChosen = (item: ContributedRepo) => changes.get(item.id) ?? item.isSelected;
  const chosenIds = all.filter(isChosen).map(({ id }) => id);

  const toggle = useCallback((id: string, isChecked: boolean) => {
    setChanges((current) => new Map(current).set(id, isChecked));
  }, []);
  const setShown = (isChecked: boolean) =>
    setChanges((current) => new Map([...current, ...shown.map(({ id }) => [id, isChecked] as const)]));

  const save = useMutation({
    mutationFn: () =>
      apiFetch<undefined>("/api/repositories", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: chosenIds }),
      }),
    onSuccess: async () => {
      // Pages with the old choice must not flash up first.
      queryClient.removeQueries({ queryKey: queryKeys.data, type: "inactive" });
      // If a sync is running already, it picks up the new repos before it ends.
      await startSync.mutateAsync("manual").catch(() => undefined);
      router.push("/");
    },
  });

  const isFinding = sync.data?.phase === "discovering" || sync.data?.discoveredAt === null;
  const hasFailed = sync.data?.status === "error";
  const allShownChosen = shown.length > 0 && shown.every(isChosen);

  let content: React.ReactNode;
  if (repos.isError && !repos.data) {
    content = <ErrorState error={repos.error} onRetry={() => void repos.refetch()} />;
  } else if (shown.length > 0) {
    content = (
      <RepoGrid>
        {shown.map((item, index) => (
          // Cards outside the screen aren't laid out until they get close.
          <li key={item.id} style={stagger(index)} className="rise [contain-intrinsic-size:auto_198px] [content-visibility:auto]">
            <RepoCard item={item} login={login} isChecked={isChosen(item)} onToggle={toggle} />
          </li>
        ))}
      </RepoGrid>
    );
  } else if (all.length > 0) {
    content = (
      <EmptyState icon={SearchIcon} title="No repositories match" action={<Button onClick={() => setSearch("")}>Clear search</Button>}>
        Check the spelling or try a shorter name.
      </EmptyState>
    );
  } else if (repos.isPending || sync.isPending || (isFinding && !hasFailed)) {
    content = <RepoGridSkeleton />;
  } else {
    content = (
      <EmptyState icon={RepoIcon} title="No repositories found">
        Public repositories where you&apos;ve opened a pull request or an issue show up here.
      </EmptyState>
    );
  }

  return (
    <>
      <PageTitle>What do you want to keep an eye on?</PageTitle>
      <p className="-mt-2 mb-8 max-w-[42rem] text-base text-fg-muted">
        These are all the public repositories where you&apos;ve opened a pull request or an issue yourself, open or closed. gitrack loads only
        the ones you pick, and you can change them any time.
      </p>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="w-full min-w-0 md:w-auto md:flex-1">
          <TextInput
            block
            aria-label="Search repositories"
            placeholder="Search repositories"
            leadingVisual={SearchIcon}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <Select aria-label="Sort repositories" value={order} onChange={(event) => setOrder(event.target.value as RepoOrder)}>
          <Select.Option value="recent">Recent activity</Select.Option>
          <Select.Option value="open">Most open</Select.Option>
          <Select.Option value="most">Most contributions</Select.Option>
          <Select.Option value="name">Name</Select.Option>
        </Select>
        <Button disabled={shown.length === 0} onClick={() => setShown(!allShownChosen)}>
          {allShownChosen ? "Clear" : "Select"} {search.trim() ? "matches" : "all"}
        </Button>
      </div>

      <div role="status" className="mb-3 flex h-6 items-center gap-2 text-sm text-fg-muted">
        {isFinding && !hasFailed ? (
          <>
            <Spinner size="small" srText={null} />
            Finding your repositories
          </>
        ) : (
          all.length > 0 && (
            <>
              {pluralize(all.length, "repository", "repositories")}
              <Button
                size="small"
                variant="invisible"
                leadingVisual={SyncIcon}
                aria-disabled={sync.data?.status === "running"}
                onClick={() => {
                  if (sync.data?.status !== "running") start("discover");
                }}
              >
                Check for new ones
              </Button>
            </>
          )
        )}
      </div>

      {content}

      <div className="sticky bottom-4 z-10 mx-auto mt-8 flex w-fit max-w-full flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-block bg-canvas py-3 pr-3 pl-6 outline-1 outline-line">
        <div className="text-base">
          <span className="font-semibold">{chosenIds.length.toLocaleString("en")} chosen</span>
          {save.error && (
            <span role="alert" className="ml-3 text-danger">
              {save.error.message}
            </span>
          )}
        </div>
        <Button
          variant="primary"
          size="large"
          disabled={chosenIds.length === 0}
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          Show my work
        </Button>
      </div>
    </>
  );
}
