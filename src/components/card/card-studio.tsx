"use client";

import { MoonIcon, SunIcon } from "@primer/octicons-react";
import { SegmentedControl, ToggleSwitch } from "@primer/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorState } from "@/components/ui/page-states";
import { PageTitle } from "@/components/ui/page-title";
import { apiFetch } from "@/lib/api/client";
import type { CardTheme } from "@/lib/card/drawing";
import { cardSnippet } from "@/lib/card/snippet";
import { pluralize } from "@/lib/format";
import { queryKeys } from "@/lib/query/keys";
import { stagger } from "@/lib/stagger";
import { useSyncStatus } from "@/lib/sync/use-sync-status";
import type { CardSettings } from "@/types/domain";
import { CardPreview } from "./card-preview";
import { CardStudioSkeleton } from "./card-studio-skeleton";
import { CopySnippet } from "./copy-snippet";

const THEMES: { value: CardTheme; label: string; icon: typeof MoonIcon }[] = [
  { value: "dark", label: "Night", icon: MoonIcon },
  { value: "light", label: "Day", icon: SunIcon },
];

const hiddenIdsOf = ({ projects }: CardSettings) => projects.filter(({ isHidden }) => isHidden).map(({ id }) => id);

export function CardStudio({ login, origin }: { login: string; origin: string }) {
  const queryClient = useQueryClient();
  const sync = useSyncStatus();
  const [theme, setTheme] = useState<CardTheme>("dark");
  const card = useQuery({
    queryKey: queryKeys.card,
    queryFn: ({ signal }) => apiFetch<CardSettings>("/api/card", { signal }),
  });
  const save = useMutation({
    mutationFn: (settings: CardSettings) =>
      apiFetch<CardSettings>("/api/card", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isEnabled: settings.isEnabled,
          includesOwnRepos: settings.includesOwnRepos,
          hiddenIds: hiddenIdsOf(settings),
        }),
      }),
    onSuccess: (saved) => queryClient.setQueryData(queryKeys.card, saved),
  });

  if (!card.data) {
    if (card.isError) return <ErrorState error={card.error} onRetry={() => void card.refetch()} />;
    return <CardStudioSkeleton />;
  }

  // Shows a change at once, and goes back if saving it fails.
  const settings = save.isPending ? save.variables : card.data;
  const { isEnabled, includesOwnRepos, projects } = settings;
  const change = (update: Partial<CardSettings>) => save.mutate({ ...settings, ...update });
  const own = projects.filter(({ isOwn }) => isOwn);
  const ownMerged = own.reduce((total, { merged }) => total + merged, 0);
  const choosable = projects.filter(({ isOwn }) => includesOwnRepos || !isOwn);

  return (
    <>
      <PageTitle>Your work, as a city</PageTitle>
      <p className="-mt-2 mb-8 max-w-[42rem] text-base text-fg-muted">
        A card for your GitHub profile. Every project you helped is a building, and every merged pull request a lit
        window. It keeps itself up to date.
      </p>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="rise">
          <CardPreview theme={theme} version={card.dataUpdatedAt} links={card.data.links} />
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <SegmentedControl aria-label="Preview" onChange={(index) => setTheme(THEMES[index]!.value)}>
              {THEMES.map(({ value, label, icon }) => (
                <SegmentedControl.Button key={value} selected={value === theme} leadingVisual={icon}>
                  {label}
                </SegmentedControl.Button>
              ))}
            </SegmentedControl>
            <span role="status" className="text-sm text-fg-muted">
              {sync.data?.phase === "discovering"
                ? "Counting your merged pull requests"
                : "Visitors see the one that fits their GitHub theme"}
            </span>
          </div>
        </div>

        <div style={stagger(3)} className="rise flex flex-col gap-8">
          <section aria-labelledby="card-public">
            <div className="flex items-center justify-between gap-4">
              <h2 id="card-public" className="text-lg font-semibold">
                Make it public
              </h2>
              <ToggleSwitch
                aria-labelledby="card-public"
                checked={isEnabled}
                disabled={save.isPending}
                onClick={() => change({ isEnabled: !isEnabled })}
              />
            </div>
            <p className="mt-1 text-sm text-fg-muted">
              {isEnabled
                ? "Anyone with the address can see your card. Switching it off takes up to an hour to reach GitHub."
                : "Only you can see it now."}
            </p>
            {isEnabled && (
              <div className="rise mt-5">
                <p className="mb-2 text-sm">
                  Paste this into the README of{" "}
                  <a href={`https://github.com/${login}/${login}`} target="_blank" rel="noreferrer" className="underline">
                    {login}/{login}
                  </a>
                  . You never have to change it again.
                </p>
                <CopySnippet text={cardSnippet(origin, login)} />
              </div>
            )}
          </section>

          {own.length > 0 && (
            <section aria-labelledby="card-own">
              <div className="flex items-center justify-between gap-4">
                <h2 id="card-own" className="text-lg font-semibold">
                  Include my own projects
                </h2>
                <ToggleSwitch
                  aria-labelledby="card-own"
                  checked={includesOwnRepos}
                  disabled={save.isPending}
                  onClick={() => change({ includesOwnRepos: !includesOwnRepos })}
                />
              </div>
              <p className="mt-1 text-sm text-fg-muted">
                {pluralize(ownMerged, "merge")} in {pluralize(own.length, "repository", "repositories")} you own.
              </p>
            </section>
          )}

          {choosable.length > 0 && (
            <fieldset disabled={save.isPending} className="m-0 min-w-0 p-0">
              <legend className="p-0 text-lg font-semibold">Projects on the card</legend>
              <p className="mt-1 mb-3 text-sm text-fg-muted">Untick the ones you want to leave out.</p>
              <ul className="max-h-72 overflow-y-auto">
                {choosable.map(({ id, name, merged, isHidden }) => (
                  <li key={id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-hover">
                      <input
                        type="checkbox"
                        checked={!isHidden}
                        onChange={() =>
                          change({
                            projects: projects.map((project) =>
                              project.id === id ? { ...project, isHidden: !isHidden } : project,
                            ),
                          })
                        }
                        className="size-4 accent-ink"
                      />
                      <span className="min-w-0 flex-1 truncate" title={name}>
                        {name}
                      </span>
                      <span className="text-fg-muted">{merged.toLocaleString("en")}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}

          {save.error && (
            <p role="alert" className="text-sm text-danger">
              {save.error.message}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
