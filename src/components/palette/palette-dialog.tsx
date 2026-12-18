"use client";

import { SearchIcon } from "@primer/octicons-react";
import { AriaStatus, Button, Dialog, type DialogHeaderProps, Spinner, TextInput } from "@primer/react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { pluralize } from "@/lib/format";
import { queryKeys } from "@/lib/query/keys";
import { useSyncStatus } from "@/lib/sync/use-sync-status";
import type { PaletteEntry } from "@/types/domain";
import { PaletteOption } from "./palette-option";
import { type IndexedEntry, indexEntries, searchEntries } from "./search-entries";

/** A finished sync invalidates the entries sooner. */
const STALE_MS = 5 * 60_000;

const PLACEHOLDER = "Search pull requests, issues and repositories";

/** Mounted only while open, so every opening starts with an empty query. */
export function PaletteDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const sync = useSyncStatus();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-option-${index}`;

  const entries = useQuery({
    queryKey: queryKeys.palette,
    queryFn: ({ signal }) => apiFetch<PaletteEntry[]>("/api/palette", { signal }),
    staleTime: STALE_MS,
  });
  const index = useMemo(() => indexEntries(entries.data ?? []), [entries.data]);
  const { items, total } = useMemo(() => searchEntries(index, query), [index, query]);

  const isSearching = query.trim() !== "";
  const hiddenCount = isSearching ? total - items.length : 0;
  // A background refresh can shorten the list.
  const active = Math.min(activeIndex, items.length - 1);

  useEffect(() => {
    if (active >= 0) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [id, active, query]);

  function openItem({ entry, href }: IndexedEntry, inNewTab: boolean) {
    if (inNewTab) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    onClose();
    if (entry.type === "repo") router.push(href);
    else window.location.assign(href);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    // While composing, keys belong to the IME. Safari marks its last one only by key code.
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      // The dialog ignores an Esc whose default is prevented.
      if (event.key === "Escape") event.preventDefault();
      return;
    }
    const last = items.length - 1;
    if (last < 0) return;
    const move = (to: number) => {
      event.preventDefault();
      setActiveIndex(to);
    };
    const current = items[active];
    if (event.key === "ArrowDown") move(active === last ? 0 : active + 1);
    else if (event.key === "ArrowUp") move(active === 0 ? last : active - 1);
    // With text in the field, Home and End move the caret as usual.
    else if (event.key === "Home" && !query) move(0);
    else if (event.key === "End" && !query) move(last);
    else if (event.key === "Enter" && current) {
      event.preventDefault();
      openItem(current, event.metaKey || event.ctrlKey);
    }
  }

  function renderHeader({ dialogLabelId }: DialogHeaderProps) {
    return (
      <Dialog.Header>
        <h1 id={dialogLabelId} className="sr-only">
          Search everything
        </h1>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <TextInput
              ref={inputRef}
              block
              role="combobox"
              aria-label={PLACEHOLDER}
              aria-expanded={items.length > 0}
              aria-controls={items.length > 0 ? listId : undefined}
              aria-autocomplete="list"
              aria-activedescendant={active >= 0 ? optionId(active) : undefined}
              placeholder={PLACEHOLDER}
              leadingVisual={SearchIcon}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={onKeyDown}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
            />
          </div>
          <Dialog.CloseButton onClose={onClose} />
        </div>
      </Dialog.Header>
    );
  }

  function renderResults() {
    if (entries.isPending) {
      return (
        <div className="flex justify-center p-6">
          <Spinner srText="Loading" />
        </div>
      );
    }
    if (!entries.data) {
      return (
        <div role="alert" className="flex flex-col items-center gap-3 p-6 text-center">
          <p>{entries.error.message}</p>
          <Button onClick={() => void entries.refetch()}>Try again</Button>
        </div>
      );
    }
    if (items.length === 0) {
      let text = "Pull requests, issues and repositories show up here once you have some.";
      if (sync.data?.selectedRepos === 0) text = "Choose repositories first. Their pull requests and issues show up here.";
      else if (isSearching) {
        text = "Nothing matches. Try fewer words, a repository name or a number like #123.";
        if (sync.data?.historySince) text += " Older items can be loaded at the end of any list.";
      }
      return <p className="p-6 text-center text-fg-muted">{text}</p>;
    }
    return (
      <>
        {!isSearching && <p className="px-3 pt-1 pb-2 text-xs font-semibold text-fg-muted">Recent</p>}
        <ul id={listId} role="listbox" aria-label={isSearching ? "Results" : "Recent"}>
          {items.map((item, itemIndex) => (
            <PaletteOption
              key={item.entry.id}
              id={optionId(itemIndex)}
              entry={item.entry}
              isActive={itemIndex === active}
              onPoint={() => setActiveIndex(itemIndex)}
              onOpen={(inNewTab) => openItem(item, inNewTab)}
            />
          ))}
        </ul>
        {hiddenCount > 0 && (
          <p className="px-3 py-2 text-xs text-fg-muted">
            {hiddenCount.toLocaleString("en")} more matched. Add a word to narrow it down.
          </p>
        )}
      </>
    );
  }

  return (
    <Dialog
      onClose={onClose}
      initialFocusRef={inputRef}
      width="xlarge"
      align="top"
      position={{ narrow: "fullscreen", regular: "center" }}
      renderHeader={renderHeader}
      renderBody={() => (
        <div className="p-2">
          <AriaStatus className="sr-only" announceOnShow delayMs={500}>
            {entries.data && (isSearching ? pluralize(total, "result") : pluralize(items.length, "recent item"))}
          </AriaStatus>
          {renderResults()}
        </div>
      )}
    />
  );
}
