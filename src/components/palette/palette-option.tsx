"use client";

import { RepoIcon } from "@primer/octicons-react";
import { IssueStateIcon, PullRequestStateIcon } from "@/components/ui/state-icon";
import type { PaletteEntry } from "@/types/domain";

interface PaletteOptionProps {
  id: string;
  entry: PaletteEntry;
  isActive: boolean;
  onPoint: () => void;
  onOpen: (inNewTab: boolean) => void;
}

/** Focus stays in the input, which points here with aria-activedescendant and handles the keys. */
export function PaletteOption({ id, entry, isActive, onPoint, onOpen }: PaletteOptionProps) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={isActive}
      // Unlike mouseenter, this doesn't fire when the list scrolls under a resting pointer.
      onMouseMove={isActive ? undefined : onPoint}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => onOpen(event.metaKey || event.ctrlKey)}
      className="flex cursor-pointer gap-3 rounded-md px-3 py-2 aria-selected:bg-hover aria-selected:outline-2 aria-selected:-outline-offset-2 aria-selected:outline-accent"
    >
      <span className="flex h-[21px] shrink-0 items-center text-fg-muted">
        <EntryIcon entry={entry} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{entry.type === "repo" ? entry.repo : entry.title}</span>
        {entry.type !== "repo" && (
          <span className="block truncate text-xs text-fg-muted">
            {entry.repo} #{entry.number}
          </span>
        )}
      </span>
    </li>
  );
}

function EntryIcon({ entry }: { entry: PaletteEntry }) {
  if (entry.type === "pull") return <PullRequestStateIcon state={entry.state} isDraft={entry.isDraft} />;
  if (entry.type === "issue") return <IssueStateIcon state={entry.state} stateReason={entry.stateReason} />;
  return <RepoIcon aria-label="Repository" />;
}
