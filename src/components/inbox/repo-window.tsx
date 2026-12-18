"use client";

import { XIcon } from "@primer/octicons-react";
import { IconButton } from "@primer/react";
import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { RepositoryView } from "@/components/repository/repository-view";
import { parseRepo } from "@/lib/filters/url-state";

/** The open repo is in the URL, so the back button closes it and a reload keeps it. */
export function useRepoWindow() {
  const name = parseRepo(useSearchParams().get("repo") ?? undefined);
  const wasOpenedHere = useRef(false);
  return {
    name,
    open: (repo: string) => {
      wasOpenedHere.current = true;
      window.history.pushState(null, "", `/?repo=${repo}`);
    },
    close: () => {
      // After a reload or from a bookmark, going back would leave gitrack.
      if (wasOpenedHere.current) window.history.back();
      else window.history.replaceState(null, "", "/");
      wasOpenedHere.current = false;
    },
  };
}

/** Everything in one repo, over the whole screen. */
export function RepoWindow({ name, onClose }: { name: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  // A layout effect, because closing must happen before React removes the element: that
  // is what puts the focus back on the card.
  useLayoutEffect(() => {
    const dialog = ref.current;
    const root = document.documentElement;
    dialog?.showModal();
    // Otherwise the close button gets the focus, and shows its tooltip right away.
    dialog?.focus();
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = "";
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={name}
      tabIndex={-1}
      // Esc. The URL decides whether the window is open, so don't let the browser close it.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // Browsers may ignore the line above when Esc is pressed repeatedly, and close it anyway.
      onClose={() => {
        if (ref.current && !ref.current.open) onClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none translate-y-0 outline-none overflow-y-auto bg-canvas p-0 text-fg opacity-100 transition-[opacity,translate] duration-300 ease-out starting:translate-y-10 starting:opacity-0"
    >
      <div className="sticky top-0 z-10 bg-canvas">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 md:px-8">
          <span className="text-sm text-fg-muted">
            <span className="hidden md:inline">Esc to close</span>
          </span>
          <IconButton icon={XIcon} aria-label="Close" variant="invisible" onClick={onClose} />
        </div>
      </div>
      <div className="mx-auto max-w-[1280px] px-4 pt-2 pb-12 md:px-8">
        <RepositoryView name={name} isWindow />
      </div>
    </dialog>
  );
}
