"use client";

import { SearchIcon } from "@primer/octicons-react";
import { IconButton } from "@primer/react";
import { useEffect, useState } from "react";
import { PaletteDialog } from "./palette-dialog";

const LABEL = "Search everything";

/** Header button plus the Cmd/Ctrl+K dialog. */
export function CommandPalette() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || event.shiftKey || event.altKey || event.isComposing) return;
      // On a Mac, Ctrl+K deletes to the end of the line in text fields.
      const isMac = /mac|iphone|ipad/i.test(navigator.platform);
      if (isMac ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (!event.repeat) setIsOpen(true);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const open = () => setIsOpen(true);
  return (
    <>
      <IconButton variant="invisible" icon={SearchIcon} aria-label={LABEL} aria-haspopup="dialog" keybindingHint="Mod+k" onClick={open} />
      {isOpen && <PaletteDialog onClose={() => setIsOpen(false)} />}
    </>
  );
}
